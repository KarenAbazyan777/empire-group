import type { ErrorCode } from "@empire/game";
import type { IceServer, OnlineErrorCode, VoiceDescription } from "@empire/protocol";
import { create } from "zustand";
import { setSignalListener, useOnlineStore } from "./online-store";

/**
 * The voice goes straight from browser to browser (WebRTC). The game server only
 * introduces them: the one who came later calls everybody who is already there.
 */

/** Milliseconds to look for ways to reach this browser before the others are told. */
const GATHER_TIME = 3000;
/** How often a lost connection is tried again before the player is told. */
const MAX_FAILURES = 2;
const LISTEN_EVERY = 200;
/** From 0 to 1. Quieter is the noise of the room. */
const SPEAKING_LEVEL = 0.02;

type Peer = {
  connection: RTCPeerConnection;
  audio: HTMLAudioElement;
  isCaller: boolean;
  failures: number;
  /** Everything about one peer happens in order. */
  work: Promise<void>;
};

type VoiceStore = {
  status: "off" | "joining" | "on";
  isMicOn: boolean;
  /** The voice numbers of those who speak at this moment. */
  speaking: number[];
  error: OnlineErrorCode | ErrorCode | "noMicrophone" | "voiceBlocked" | null;
  join: () => Promise<void>;
  leave: () => void;
  setMicOn: (isMicOn: boolean) => void;
  clearError: () => void;
};

let microphone: MediaStream | null = null;
let iceServers: IceServer[] = [];
let ears: { context: AudioContext; analyser: AnalyserNode } | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
const peers = new Map<number, Peer>();

export const useVoiceStore = create<VoiceStore>()((set, get) => {
  /** Asks the server for a place, and starts again without the old connections. */
  async function enter() {
    set({ status: "joining" });
    closePeers();
    const reply = await useOnlineStore.getState().joinVoice();
    // The player may have changed their mind in the meantime.
    if (get().status !== "joining") return;
    if (!reply.isOk) return stop(reply.error);
    iceServers = reply.iceServers;
    set({ status: "on" });
    meetEverybody();
  }

  function stop(error: VoiceStore["error"] = null) {
    closePeers();
    clearInterval(timer);
    for (const track of microphone?.getTracks() ?? []) track.stop();
    microphone = null;
    void ears?.context.close();
    ears = null;
    set({ status: "off", isMicOn: false, speaking: [], error });
  }

  /** Brings the connections in line with the players who are in the voice chat now. */
  function meetEverybody() {
    const { room, status, muted } = useOnlineStore.getState();
    if (!room) {
      if (get().status !== "off") stop();
      return;
    }
    if (get().status !== "on" || status !== "connected") return;
    const ownId = room.players[room.seat]?.voiceId ?? null;
    // The connection to the server was lost for a moment, or the room became public.
    if (ownId === null) return void enter();

    const names = new Map(
      room.players.flatMap(({ voiceId, name }) =>
        voiceId === null || voiceId === ownId ? [] : [[voiceId, name] as const],
      ),
    );
    for (const id of peers.keys()) if (!names.has(id)) closePeer(id);
    for (const [id, name] of names) {
      const peer = peers.get(id) ?? meet(id, ownId > id);
      peer.audio.muted = muted.includes(name);
    }
  }

  function meet(id: number, isCaller: boolean): Peer {
    const connection = new RTCPeerConnection({ iceServers });
    const audio = new Audio();
    audio.autoplay = true;
    const peer: Peer = { connection, audio, isCaller, failures: 0, work: Promise.resolve() };
    peers.set(id, peer);
    for (const track of microphone?.getTracks() ?? []) connection.addTrack(track, microphone!);

    connection.ontrack = ({ track }) => {
      audio.srcObject = new MediaStream([track]);
      void audio.play().catch(() => {});
    };
    connection.onconnectionstatechange = () => {
      if (connection.connectionState === "connected") peer.failures = 0;
      if (connection.connectionState !== "failed") return;
      peer.failures++;
      if (peer.failures > MAX_FAILURES) set({ error: "voiceBlocked" });
      else if (isCaller) call(id, peer);
    };
    if (isCaller) call(id, peer);
    return peer;
  }

  function call(id: number, peer: Peer) {
    const iceRestart = peer.failures > 0;
    doInOrder(peer, async () => {
      await tell(id, peer, await peer.connection.createOffer({ iceRestart }));
    });
  }

  setSignalListener((from, description) => {
    const peer = peers.get(from);
    if (!peer) return;
    doInOrder(peer, async () => {
      await peer.connection.setRemoteDescription(description);
      if (description.type === "offer") await tell(from, peer, await peer.connection.createAnswer());
    });
  });

  async function tell(id: number, { connection }: Peer, own: RTCSessionDescriptionInit) {
    await connection.setLocalDescription(own);
    await waitForAddresses(connection);
    const { type, sdp } = connection.localDescription!;
    useOnlineStore.getState().signal(id, { type, sdp } as VoiceDescription);
  }

  function doInOrder(peer: Peer, work: () => Promise<void>) {
    peer.work = peer.work.then(work).catch((error: unknown) => {
      // A connection that was closed halfway is no problem.
      if (peer.connection.connectionState !== "closed") console.warn("Voice:", error);
    });
  }

  function listen() {
    const speaking: number[] = [];
    const { room } = useOnlineStore.getState();
    const ownId = room?.players[room.seat]?.voiceId;
    if (ownId && get().isMicOn && getOwnLevel() > SPEAKING_LEVEL) speaking.push(ownId);
    for (const [id, { connection, audio }] of peers) {
      const source = connection.getReceivers()[0]?.getSynchronizationSources()[0];
      if (!audio.muted && (source?.audioLevel ?? 0) > SPEAKING_LEVEL) speaking.push(id);
    }
    if (speaking.join() !== get().speaking.join()) set({ speaking });
  }

  useOnlineStore.subscribe((now, before) => {
    if (now.room !== before.room || now.muted !== before.muted || now.status !== before.status)
      meetEverybody();
  });

  return {
    status: "off",
    isMicOn: false,
    speaking: [],
    error: null,
    join: async () => {
      if (get().status !== "off") return;
      set({ status: "joining", error: null });
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch {
        return stop("noMicrophone");
      }
      if (get().status !== "joining") {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      microphone = stream;
      hearMyself(stream);
      set({ isMicOn: true });
      timer = setInterval(listen, LISTEN_EVERY);
      await enter();
    },
    leave: () => {
      if (get().status === "off") return;
      stop();
      if (useOnlineStore.getState().room) useOnlineStore.getState().leaveVoice();
    },
    setMicOn: (isMicOn) => {
      for (const track of microphone?.getTracks() ?? []) track.enabled = isMicOn;
      set({ isMicOn });
    },
    clearError: () => set({ error: null }),
  };
});

function closePeer(id: number) {
  const peer = peers.get(id);
  if (!peer) return;
  peers.delete(id);
  peer.connection.close();
  peer.audio.srcObject = null;
}

function closePeers() {
  for (const id of [...peers.keys()]) closePeer(id);
}

function waitForAddresses(connection: RTCPeerConnection): Promise<void> {
  if (connection.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    const late = setTimeout(resolve, GATHER_TIME);
    connection.addEventListener("icegatheringstatechange", () => {
      if (connection.iceGatheringState !== "complete") return;
      clearTimeout(late);
      resolve();
    });
  });
}

function hearMyself(stream: MediaStream) {
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  // About as long as the pause between two looks, so that no short word is missed.
  analyser.fftSize = 8192;
  context.createMediaStreamSource(stream).connect(analyser);
  void context.resume().catch(() => {});
  ears = { context, analyser };
}

function getOwnLevel(): number {
  if (!ears) return 0;
  const samples = new Float32Array(ears.analyser.fftSize);
  ears.analyser.getFloatTimeDomainData(samples);
  return Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
}
