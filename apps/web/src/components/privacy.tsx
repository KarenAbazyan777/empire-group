"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useSettingsStore } from "@/store/settings-store";
import { LanguagePicker } from "./language-picker";

const CONTACT = "https://github.com/KarenAbazyan777/empire-group/issues";

/** Apart from the other texts, because only this page needs them. */
const TEXTS = {
  en: {
    title: "What we keep about you",
    back: "To the game",
    contact: "Questions: ",
    items: [
      ["Without an account", "Your settings, your name and a local game stay in your own browser. In an online room the server knows your name, your messages and your moves while the room is open, and then forgets them. While the server is being updated, open games wait in the database for up to 15 minutes, without the messages. When an online game ends, its date, the names used in it and the places are kept."],
      ["With an account", "Google tells us your name and your email address. We keep them, the browser you signed in with, and the results of your online games. We do not get your Google password, and we do not keep your picture."],
      ["Who sees it", "The other players see only the name that you write in a game, also in the list of the best players. Nobody sees your email address but you. We do not sell or share data, and there are no ads and no trackers."],
      ["Chat and voice", "Chat messages are not stored after the room is closed. Voices go from browser to browser, or through a relay server (Metered) when the network demands it, and are never recorded. In the voice chat, the players of the same private room can learn each other's internet address."],
      ["Cookies", "One cookie keeps you signed in. Without an account there is none."],
      ["Where it is", "The site is on Vercel, the game server on Render and the database on Neon. Like every website, they see your internet address when you visit."],
      ["Deleting it", "The button \"Delete my account\" in the account window removes your account, your email address and your name in old games at once."],
    ],
  },
  ru: {
    title: "Что мы храним о вас",
    back: "К игре",
    contact: "Вопросы: ",
    items: [
      ["Без аккаунта", "Настройки, имя и игра на одном устройстве остаются в вашем браузере. В онлайн-комнате сервер знает ваше имя, сообщения и ходы, пока комната открыта, а потом забывает. Пока сервер обновляется, открытые игры до 15 минут ждут в базе данных, без сообщений. Когда онлайн-игра заканчивается, сохраняются её дата, имена в ней и места."],
      ["С аккаунтом", "Google сообщает нам ваше имя и адрес почты. Мы храним их, браузер, с которого вы вошли, и результаты ваших онлайн-игр. Ваш пароль от Google мы не получаем, фотографию не храним."],
      ["Кто это видит", "Другие игроки видят только имя, которое вы пишете в игре, в том числе в списке лучших. Адрес почты видите только вы. Мы не продаём и не передаём данные, рекламы и слежки здесь нет."],
      ["Чат и голос", "Сообщения не хранятся после закрытия комнаты. Голос идёт из браузера в браузер или через сервер-посредник (Metered), если этого требует сеть, и никогда не записывается. В голосовом чате игроки одной закрытой комнаты могут узнать интернет-адреса друг друга."],
      ["Cookies", "Один файл cookie помнит, что вы вошли. Без аккаунта его нет."],
      ["Где это хранится", "Сайт находится на Vercel, игровой сервер на Render, база данных на Neon. Как любой сайт, они видят ваш интернет-адрес при посещении."],
      ["Удаление", "Кнопка «Удалить аккаунт» в окне аккаунта сразу удаляет аккаунт, адрес почты и ваше имя в старых играх."],
    ],
  },
  hy: {
    title: "Ինչ ենք պահում քո մասին",
    back: "Դեպի խաղ",
    contact: "Հարցերի համար՝ ",
    items: [
      ["Առանց հաշվի", "Կարգավորումներդ, անունդ և մեկ սարքով խաղը մնում են քո բրաուզերում։ Օնլայն սենյակում սերվերը գիտի անունդ, հաղորդագրություններդ և քայլերդ, քանի դեռ սենյակը բաց է, հետո մոռանում է։ Մինչ սերվերը թարմացվում է, բաց խաղերը մինչև 15 րոպե սպասում են տվյալների բազայում՝ առանց հաղորդագրությունների։ Երբ օնլայն խաղն ավարտվում է, պահվում են դրա ամսաթիվը, խաղի մեջ գրված անունները և տեղերը։"],
      ["Հաշվով", "Google-ը մեզ հայտնում է անունդ և էլ. փոստիդ հասցեն։ Պահում ենք դրանք, բրաուզերը, որով մտել ես, և օնլայն խաղերիդ արդյունքները։ Google-ի գաղտնաբառդ մենք չենք ստանում, նկարդ չենք պահում։"],
      ["Ով է տեսնում", "Մյուս խաղացողները տեսնում են միայն այն անունը, որը գրում ես խաղում, նաև լավագույնների ցուցակում։ Էլ. փոստդ տեսնում ես միայն դու։ Տվյալներ չենք վաճառում և չենք փոխանցում, գովազդ և հետևող ծրագրեր չկան։"],
      ["Չատ և ձայն", "Հաղորդագրությունները չեն պահվում սենյակը փակվելուց հետո։ Ձայնը գնում է բրաուզերից բրաուզեր կամ միջնորդ սերվերով (Metered), եթե ցանցն է պահանջում, և երբեք չի ձայնագրվում։ Ձայնային չատում նույն փակ սենյակի խաղացողները կարող են իմանալ իրար ինտերնետային հասցեն։"],
      ["Cookie", "Մեկ cookie հիշում է, որ մտել ես։ Առանց հաշվի այն չկա։"],
      ["Որտեղ է պահվում", "Կայքը Vercel-ում է, խաղի սերվերը՝ Render-ում, տվյալների բազան՝ Neon-ում։ Ինչպես ցանկացած կայք, նրանք այցելելիս տեսնում են ինտերնետային հասցեդ։"],
      ["Ջնջելը", "Հաշվի պատուհանի «Ջնջել հաշիվս» կոճակն անմիջապես ջնջում է հաշիվդ, էլ. փոստդ և անունդ հին խաղերում։"],
    ],
  },
};

export function Privacy() {
  const locale = useSettingsStore((store) => store.locale) ?? "en";
  const { title, back, contact, items } = TEXTS[locale];

  useEffect(() => void useSettingsStore.persist.rehydrate(), []);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return (
    <main className="min-h-dvh table-surface p-4 text-text">
      <article className="mx-auto max-w-2xl rounded-2xl border-2 border-t-8 border-ink border-t-action bg-paper p-4 text-stone-900 shadow-2xl sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <Link href="/" className="font-bold text-accent underline">
            {back}
          </Link>
          <LanguagePicker />
        </div>
        <h1 className="mb-4 font-display text-2xl font-black">{title}</h1>
        {items.map(([heading, text]) => (
          <section key={heading} className="mb-4">
            <h2 className="font-display text-base font-bold text-group-red">{heading}</h2>
            <p className="text-sm">{text}</p>
          </section>
        ))}
        <p className="text-sm">
          {contact}
          <a href={CONTACT} className="font-semibold text-accent underline">
            GitHub
          </a>
        </p>
      </article>
    </main>
  );
}
