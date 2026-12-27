# Spec 007 · Демо-акаунт для рев'ю App Store і Google Play (інструкція для Руслана)

Агент нічого з цього не створює на проді. Кожен крок робиш ти після свого «так». Пароль демо-акаунта **не пишемо в
репо**: він вводиться лише в App Store Connect (App Review Information) і в Play Console (App access).

## Навіщо
Рев'юерам Apple і Google потрібен акаунт, у якому одразу видно салон, послуги і записи. Без нього типова відмова:
Apple 2.1 «App Completeness» або Play «App access».

## Кроки

| # | Крок | Що робиш | Ризик / зауваження |
|---|---|---|---|
| 0 | Пошта | Візьми адресу, яку ти реально читаєш (наприклад, плюс-аліас своєї пошти). Окремої скриньки для демо в нас немає. | На неї прийде 6-значний код при реєстрації. Рев'юер вводить лише email і пароль: код при вході не потрібен. |
| 1 | Реєстрація | У **застосунку** (TestFlight-збірка): Create account → ім'я «Demo Owner» → email з кроку 0 → новий довгий пароль (з менеджера паролів) → код з листа. | Реєстрація через застосунок одночасно перевіряє шлях «салон створено з телефону». |
| 2 | Салон | Setup: назва **Demo Barber Co**, посилання `demo-barber-co` (або інше вільне), категорія Barbershop, часовий пояс America/Chicago, години 09:00–19:00. | Сторінка салону публічна за посиланням: випадкова людина теоретично може записатися. Посилання ніде не поширюємо. |
| 3 | Послуги | Salon → Services: «Haircut» $35 / 45 хв, «Beard trim» $20 / 30 хв, «Haircut + Beard» $50 / 60 хв. | — |
| 4 | Барбери | Salon → Barbers: «Alex», «Sam». Фото: синтетичні або без фото. **Не фото реальних людей.** | — |
| 5 | Записи | **New booking** на завтра й післязавтра, 5–6 записів, вигадані імена (Jordan, Chris, Taylor…), **без телефону і email**, перемикач «Send the client a confirmation» **вимкнений**. | Без контактів нікому не підуть лист чи SMS, навіть якщо рев'юер скасує або перенесе запис. |
| 6 | Push і QR | Account → Turn on notifications (для скріншотів), QR відкривається. | — |
| 7 | Підписка | **Не оформлюй** trial у Stripe для демо. Без checkout `sub_status` порожній, і Account показує сірий рядок «No subscription yet». Trial (14 днів через Stripe checkout) після кінця дає червоний рядок «Your free trial has ended», а це гірше для рев'ю. | Агент не перевіряв, чи сайт або публічна сторінка щось обмежують для салону без підписки. Перевір на кроці «Перевірка». Якщо обмежують, варіант такий: статус active вручну. Це SQL на проді, на нього потрібне окреме «так». |
| 8 | Записи «на завтра» старіють | Перед кожною подачею додай 3–4 нові записи на найближчі дні (крок 5). | — |

**Не роби в демо-акаунті «Delete account».** Це вимкне салон і заблокує вхід. Якщо рев'юер сам це зробить, демо
доведеться створити заново з новою адресою.

## Текст для App Review Information (Notes), англійською

```
Demo account (salon owner):
  Email: <demo email>
  Password: <entered only in App Store Connect>

The account owns the salon "Demo Barber Co" with services, two barbers and bookings for the next days.
- Today / Week: the salon calendar. Tap a booking to move or cancel it.
- "+" adds a walk-in or phone booking. Demo bookings have no client contacts, so no messages are sent.
- Salon: services, barbers, hours, photos, QR code and booking link.
- Clients book on the web (no app needed); the app is for the salon owner.

Billing: the subscription is managed on our website, not in the app. The app sells nothing and shows
only the plan status. Outside the US storefront there is no link or call to action to buy.

Account deletion: Salon > Account > Delete account (also https://www.noblelink.app/account/delete).
```

Для Play Console (App access) той самий email і пароль та перші три рядки опису.

## Перевірка після створення (можна дати агентові)
- Вийти, знову увійти демо-акаунтом на чистому пристрої чи симуляторі. Today показує записи, і нічого не просить
  коду.
- Сторінка `https://www.noblelink.app/salon/<посилання>` відкривається з послугами.
