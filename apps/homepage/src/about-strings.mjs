/*
 * 關於我們（/{lang}/about/）、聯絡我們（/{lang}/contact/，意見表單）與隱私權政策（/{lang}/privacy/）的文案，8 種語言（2026-10-22）。
 * prerender 會把這份併進 STRINGS[lang].about。各語言逐句照當地說法寫，不要丟翻譯 API。
 *
 * 表單送到 apps/feedback（Cloudflare Worker，寄到 woohop.app@gmail.com）。
 * 類型的鍵（recommend / idea / collab / other；回報問題併進 idea「修改建議」）兩邊要一致：apps/feedback/src/feedback.js 的 TYPES。
 *
 * 隱私權政策的段落可以用 **粗體** 與 [文字](網址)。內容要跟網站實際做的事一致：
 * 加了新的第三方服務（例如廣告、贊助金流）就要改這裡，也要改 updated 日期。
 */

export const FEEDBACK_TYPES = ['recommend', 'idea', 'collab', 'other'];

const GA_OPTOUT = 'https://tools.google.com/dlpage/gaoptout';
const GOOGLE_PARTNERS = 'https://policies.google.com/technologies/partner-sites';

const GOOGLE_ADS_SETTINGS = 'https://adssettings.google.com';
const ABOUT_ADS = 'https://www.aboutads.info';

export const ABOUT = {
  'zh-TW': {
    seoTitle: '關於我們｜Woohop 免費團康破冰遊戲',
    seoDesc: 'Woohop 是免費的線上團康與破冰遊戲網站：打開就能玩、不用註冊，每個遊戲都附玩法與帶領說明，支援 8 種語言。',
    h1: '關於 Woohop',
    lead: '讓帶活動變簡單：打開網頁就能玩的團康、破冰遊戲與桌遊小工具。',
    storyTitle: '嗨，我是 Woohop 的創辦人',
    story: [
      '我們教會小組會輪流帶破冰遊戲。輪到的人不一定都擅長：有些長輩不太知道怎麼說明規則，有些人站到大家面前，就不知道下一步要做什麼。',
      '我就想，如果手機可以幫忙說明規則、出題、計時，那誰都可以帶。Woohop 就是這樣開始的。',
      '所以這裡的遊戲打開就能玩，規則也寫成可以照著念的話。除了小組，課堂、公司活動、朋友聚會也都適合；另外還有阿瓦隆語音主持、節拍器這類玩桌遊用得到的小工具。',
      '我希望主持人可以帶得很輕鬆，不用緊張。更希望玩完之後，大家比原本更認識彼此一點，也多了一些話可以聊。',
      '我的目標是做 100 個遊戲。如果你用 Woohop 帶過活動，歡迎在下面告訴我，你們玩得怎麼樣。',
    ],
    contactHeading: '聯絡我們',
    contactLead: '想推薦遊戲、發現哪裡壞掉、或有任何建議，都歡迎告訴我們，每一則都會看。',
    mailLead: '也可以直接寫信給我們：',
    threadsLead: '新遊戲和開發過程都在 Threads：',
    form: {
      type: '想跟我們說什麼？',
      types: { recommend: '推薦遊戲', idea: '修改建議', collab: '合作邀約', other: '其他' },
      game: '跟哪個遊戲有關？（選填）',
      gameNone: '沒有特定的',
      gameSearch: '打字找遊戲，例如「炸彈」',
      gameNoMatch: '找不到符合的遊戲',
      gameSite: '網站整體',
      message: '內容',
      placeholders: {
        recommend: '遊戲叫什麼、怎麼玩、適合幾個人？',
        idea: '哪裡壞掉、或哪裡可以更好？如果是問題，請寫在哪一頁、發生什麼事，用手機還是電腦。',
        collab: '簡單介紹你和想合作的內容',
        other: '想說什麼都可以',
      },
      email: '你的 Email（選填）',
      emailHelp: '想收到回覆再留，只會用來回覆你。',
      send: '送出',
      sending: '送出中…',
      sentTitle: '收到了，謝謝你！',
      sentDesc: '我們會仔細看。有留 Email 的話，需要時會回信給你。',
      again: '再寫一則',
      errMessage: '請至少寫 5 個字。',
      errEmail: 'Email 格式好像不對。',
      errRate: '送出太多次了，請過一分鐘再試。',
      errServer: '送出失敗，請稍後再試，或直接寫信給我們。',
      privacyNote: '送出即表示你同意我們依照{link}處理這則訊息。',
    },
    privacy: {
      seoTitle: '隱私權政策｜Woohop',
      seoDesc: 'Woohop 如何處理你的資料：不用註冊、不收集個人資料；使用 Google Analytics 匿名統計，房間資料 3 小時沒有動作就刪除。',
      h1: '隱私權政策',
      updated: '最後更新：2027 年 1 月 1 日',
      lead: 'Woohop（www.vibeweb100.com）是免費的團康與破冰遊戲網站。這一頁說明我們會接觸到哪些資料、怎麼使用，以及你可以怎麼做。',
      sections: [
        ['目前不用註冊', [
          '現在使用 Woohop 不需要帳號，我們也不會要你提供姓名、電話、地址或任何身分資料。如果未來推出會員功能，註冊會是自願的，而且我們會先更新這一頁，說明會收集哪些資料、怎麼使用。',
        ]],
        ['你在遊戲裡輸入的內容', [
          '需要多支手機一起玩的房間型遊戲（例如{rooms}），會把你輸入的暱稱和作答暫存在我們的伺服器，讓同一個房間的人看得到。**房間 3 小時沒有任何動作就會整個刪除**，我們不會另外保存。',
          '只用一支手機或不用手機的遊戲、以及桌遊小工具，都在你的裝置上執行，內容不會傳到伺服器（聲音模仿大賽的「出題傳給朋友」例外，見下面的說明）。',
        ]],
        ['意見表單', [
          '你透過「聯絡我們」送出的內容，以及你自願留下的 Email，會寄到我們的信箱。只用來回覆你和改進網站，不會拿去行銷，也不會提供給其他人。',
        ]],
        ['注音猜禮物的 Email 與題目', [
          '注音猜禮物是活動前先出題、聚會當天揭曉，所以活動資料（暱稱、題目、提示、誰抽到誰）會在伺服器保留 **30 天**，到期自動刪除。',
          '你自願留下的 Email，用來寄你要準備的題目、最後的結果，以及主辦專用網址。信件由 Google（Gmail 與 Apps Script）寄出，Email 會另外記在我們的伺服器和 Google 試算表，活動刪除後也會保留；只有勾選「也願意收到 Woohop 新遊戲的消息」的人，才會收到新遊戲的通知。',
          '大家出的題目（想要的禮物和注音，**不含暱稱與 Email**）會匿名留下來，當作其他人想題目時的參考。',
          '想刪除你的 Email，請寫信到 {mail}。',
        ]],
        ['聲音模仿大賽的錄音與 Email', [
          '一般玩法的錄音只在你的裝置上處理，不會上傳。只有使用「出題傳給朋友」時，會把下面這些存在我們的伺服器：你出的題目（錄音，或你從音檔、影片選的那 5 秒聲音）、你放的題目圖片或影片裡的一張畫面、暱稱、分數，以及你同意讓大家聽的模仿錄音。影片本身不會上傳，圖片上傳前會先在你的裝置縮小，並去掉拍攝地點等資訊。',
          '沒有放進大家的題庫的題目，有連結的人才看得到題目和排行榜，我們不會公開列出。**30 天後整題自動刪除**，出題的人也可以自己提前刪掉。題目有問題可以按頁面上的「檢舉這一題」。',
          '出題的人可以自己選擇把題目「放進題庫」。這時任何人都可能隨機玩到這一題，看到題目的聲音、圖片、暱稱和排行榜，也聽得到挑戰者同意公開的模仿錄音。**公開的題目不設期限，會一直保留**，直到出題的人拿出來（再保留 30 天後刪除）或刪掉。公開之前朋友留下的錄音會先刪除，只留暱稱和分數。題目被檢舉就會下架。挑戰者想收回錄音，可以取消勾選後再玩一次，或寫信到 {mail}。',
          '你自願留下的 Email，用來把音檔寄給你自己。信件由 Google（Gmail 與 Apps Script）寄出，音檔會附在信裡；Email 會另外記在我們的 Google 試算表，題目刪除後也會保留。只有勾選「也願意收到 Woohop 新遊戲的消息」的人，才會收到新遊戲的通知。想刪除你的 Email，請寫信到 {mail}。',
        ]],
        ['瀏覽器儲存與 Cookie', [
          '我們用瀏覽器的本機儲存（localStorage）和一個名為 web100_lang 的 Cookie，記住你選的語言、深淺模式和遊戲設定。這些只存在你的裝置上，不會用來追蹤你。',
        ]],
        ['使用統計（Google Analytics）', [
          '我們使用 Google Analytics 4 了解網站的使用情況，例如哪些頁面被打開、用什麼裝置、大約從哪個國家或地區來，以及在遊戲裡按了哪些按鈕。這些是匿名的統計資料，用來決定要改進哪些遊戲。',
          'Google Analytics 會在你的瀏覽器設定 Cookie。想知道 Google 怎麼處理這些資料，請看[Google 的說明](' + GOOGLE_PARTNERS + ')；不想被統計，可以安裝 [Google Analytics 停用外掛程式](' + GA_OPTOUT + ')。',
        ]],
        ['主機與其他服務', [
          '網站和遊戲伺服器由 Cloudflare 提供，字型來自 Google Fonts。這些服務為了安全與維運，會留下一般的連線紀錄（例如 IP 位址、瀏覽器類型），我們不會用這些資料辨識你是誰。',
        ]],
        ['廣告', [
          'Woohop 免費給大家玩，我們用 Google AdSense 的廣告來支付網站的開銷。廣告放在玩法說明、攻略這類閱讀的頁面、桌遊助手的工具頁，以及部分遊戲開始前的規則說明畫面，**遊戲進行中不會出現廣告**。',
          '包括 Google 在內的第三方廣告商會使用 Cookie，依照你之前造訪這個網站或其他網站的紀錄放送廣告。Google 使用廣告 Cookie，讓它和合作夥伴可以根據你造訪這個網站和其他網站的情形，向你顯示廣告。過程中，這些廣告商可能會取得你的 IP 位址、瀏覽器與裝置資訊，以及你看過的頁面。',
          '**你可以關掉個人化廣告**：到 [Google 廣告設定](' + GOOGLE_ADS_SETTINGS + ')調整，或到 [aboutads.info](' + ABOUT_ADS + ') 停用其他廣告商的個人化廣告。關掉之後還是會看到廣告，只是不會依照你的瀏覽紀錄挑選。',
          '你在遊戲裡輸入的暱稱、題目和作答，以及你留給我們的 Email，我們都不會提供給廣告商。如果你在歐洲經濟區、英國或瑞士，廣告開始顯示前會先詢問你是否同意使用廣告 Cookie；之後想改變選擇，可以點有廣告的頁面最下方的隱私權與 Cookie 設定。想了解更多，請看 [Google 怎麼使用合作網站的資料](' + GOOGLE_PARTNERS + ')。',
        ]],
        ['兒童', [
          '各年齡的團體都可以使用 Woohop，我們不會刻意收集任何人的個人資料。如果孩子透過表單留下了 Email 或其他資料，家長可以寫信請我們刪除。',
        ]],
        ['你的權利與聯絡方式', [
          '想查詢或刪除你透過表單提供的資料，或對這份政策有任何問題，請寫信到 {mail}，或使用[聯絡表單]({contact})。',
        ]],
        ['政策更新', [
          '這份政策如果有變更，會更新這一頁和上面的日期。',
        ]],
      ],
    },
  },

  en: {
    seoTitle: 'About us | Woohop — free group games and icebreakers',
    seoDesc: 'Woohop is a free website of group games and icebreakers that run in your browser — no sign-up, with rules and host tips for every game, in 8 languages.',
    h1: 'About Woohop',
    lead: 'Making it easy to run an activity: group games, icebreakers and board game helpers that work right in your browser.',
    storyTitle: 'Hi, I’m the founder of Woohop',
    story: [
      'In my church small group, we take turns leading the icebreaker. Not everyone finds it easy: some of our older members struggle to explain the rules, and some people get up in front of the group and don’t know what to do next.',
      'So I thought: if a phone could explain the rules, ask the questions and keep time, anyone could lead. That’s how Woohop started.',
      'That’s why the games here work as soon as you open them, and the rules are written so you can simply read them out. They’re great for classrooms, team events and get-togethers with friends, too. There are also board game helpers, like a voice narrator for Avalon and a metronome.',
      'I want hosting to feel easy, with nothing to be nervous about. Even more, I hope everyone goes home knowing each other a little better, with more to talk about.',
      'My goal is to make 100 games. If you’ve used Woohop with your group, tell me below how it went!',
    ],
    contactHeading: 'Contact us',
    contactLead: 'Want to suggest a game, found something broken, or have an idea? Tell us — we read every message.',
    mailLead: 'Or email us directly:',
    threadsLead: 'Follow new games on Threads:',
    form: {
      type: 'What’s it about?',
      types: { recommend: 'Suggest a game', idea: 'Feedback', collab: 'Partnership', other: 'Other' },
      game: 'Which game? (optional)',
      gameNone: 'Not a specific one',
      gameSearch: 'Type to find a game, e.g. “bomb”',
      gameNoMatch: 'No matching game',
      gameSite: 'The website in general',
      message: 'Message',
      placeholders: {
        recommend: 'What’s the game called, how is it played, and for how many people?',
        idea: 'Something broken, or something that could be better? For a problem, tell us which page, what happened, and whether you were on a phone or computer.',
        collab: 'Tell us a little about yourself and what you have in mind',
        other: 'Anything you’d like to say',
      },
      email: 'Your email (optional)',
      emailHelp: 'Only if you’d like a reply. We’ll use it for nothing else.',
      send: 'Send',
      sending: 'Sending…',
      sentTitle: 'Got it — thank you!',
      sentDesc: 'We’ll read it carefully. If you left an email, we’ll reply when needed.',
      again: 'Write another',
      errMessage: 'Please write at least 5 characters.',
      errEmail: 'That email address doesn’t look right.',
      errRate: 'Too many messages — please try again in a minute.',
      errServer: 'Couldn’t send. Please try again later, or email us directly.',
      privacyNote: 'By sending, you agree that we handle this message as described in our {link}.',
    },
    privacy: {
      seoTitle: 'Privacy policy | Woohop',
      seoDesc: 'How Woohop handles your data: no sign-up and no personal data collected. Anonymous Google Analytics stats; game rooms are deleted after 3 hours of inactivity.',
      h1: 'Privacy policy',
      updated: 'Last updated: January 1, 2027',
      lead: 'Woohop (www.vibeweb100.com) is a free website of group games and icebreakers. This page explains what data we come across, how we use it, and the choices you have.',
      sections: [
        ['No sign-up for now', [
          'You don’t need an account to use Woohop today, and we don’t ask for your name, phone number, address or any other identifying information. If we introduce accounts in the future, signing up will be optional, and we’ll update this page first to explain what we collect and how we use it.',
        ]],
        ['What you type in games', [
          'Room games played on several phones (such as {rooms}) temporarily store the nicknames and answers you enter on our server so others in the same room can see them. **A room is deleted entirely after 3 hours without activity**, and we keep no other copy.',
          'Games played on one phone or with no phone, and the board game tools, run on your device — nothing you enter is sent to a server (except “Send friends a sound” in the Sound Mimic Challenge, explained below).',
        ]],
        ['Contact form', [
          'What you send through “Contact us”, and any email address you choose to leave, is delivered to our inbox. We use it only to reply to you and improve the site — never for marketing, and never shared with anyone else.',
        ]],
        ["Gift Initials: emails and wishes", [
          "In Gift Initials, everyone writes their wish before the party and the answers are revealed on the day, so event data (nicknames, wishes, hints and who drew whom) is kept on our server for **30 days** and then deleted automatically.",
          "If you choose to leave an email, we use it to send the clue you need to shop for, the final results, and the host link. Emails are sent through Google (Gmail and Apps Script). Your email is also recorded on our server and in a Google Sheet and is kept after the event is deleted; only people who tick “Also send me news about new Woohop games” get news about new games.",
          "Everyone’s wishes (the gift and its letter clue, **without nicknames or emails**) are kept anonymously as ideas for other players.",
          "To have your email deleted, write to {mail}.",
        ]],
        ['Sound Mimic Challenge: recordings and emails', [
          'In the regular game, recordings are processed only on your device and never uploaded. Only when you use “Send friends a sound” do we store the following on our server: the sound you set (your recording, or the 5 seconds you picked from an audio or video file), its picture or one frame from the video, nicknames, scores, and any take you agree to let others hear. The video itself is never uploaded, and pictures are shrunk on your device first, which also removes details such as where they were taken.',
          'Unless a sound has been made public, only people with the link can see it and its leaderboard; we don’t list it publicly. **Everything is deleted automatically after 30 days**, and the person who made it can delete it sooner. If something is wrong, use “Report this sound” on the page.',
          'The person who made a sound can choose to add it to the public sounds. Anyone may then get it at random, see its audio, picture, nicknames and leaderboard, and hear the recordings that players agreed to share. **Public sounds have no time limit and stay up** until the person who made them takes them out (they are then deleted after another 30 days) or deletes them. Recordings friends left before a sound was made public are deleted first; only nicknames and scores remain. A reported sound is taken out of the public sounds. To take back a recording, untick the box and play again, or email {mail}.',
          'If you choose to leave an email, we use it to send the audio to you. Emails are sent through Google (Gmail and Apps Script) with the audio attached. Your email is also recorded in our Google Sheet and is kept after the sound is deleted; only people who tick “Also send me news about new Woohop games” get news about new games. To have your email deleted, write to {mail}.',
        ]],
        ['Browser storage and cookies', [
          'We use your browser’s local storage and one cookie named web100_lang to remember your language, light or dark mode, and game settings. These stay on your device and are not used to track you.',
        ]],
        ['Usage statistics (Google Analytics)', [
          'We use Google Analytics 4 to understand how the site is used — which pages are opened, on what kind of device, from roughly which country or region, and which buttons are pressed in games. These are anonymous statistics that help us decide what to improve.',
          'Google Analytics sets cookies in your browser. To learn how Google uses this data, see [Google’s explanation](' + GOOGLE_PARTNERS + '). To opt out, you can install the [Google Analytics opt-out browser add-on](' + GA_OPTOUT + ').',
        ]],
        ['Hosting and other services', [
          'The website and game servers are provided by Cloudflare, and fonts are loaded from Google Fonts. For security and operations these services keep ordinary connection logs (such as IP address and browser type); we don’t use them to identify you.',
        ]],
        ['Advertising', [
          'Woohop is free to play, and Google AdSense ads help cover the cost of running the site. Ads appear on reading pages such as game rules and guides, on the game night helper pages, and on the rules screen shown before some games start. **There are no ads while you are playing.**',
          'Third-party vendors, including Google, use cookies to serve ads based on your previous visits to this website or other websites. Google’s use of advertising cookies enables it and its partners to serve ads to you based on your visits to this site and other sites on the internet. In the process, these vendors may receive your IP address, information about your browser and device, and the pages you viewed.',
          '**You can turn off personalized ads** in [Google’s Ads Settings](' + GOOGLE_ADS_SETTINGS + '), or opt out of other vendors’ personalized ads at [aboutads.info](' + ABOUT_ADS + '). You will still see ads, but they won’t be chosen based on your browsing.',
          'We don’t give advertisers the nicknames, prompts, or answers you enter in games, or any email address you leave with us. If you are in the European Economic Area, the UK, or Switzerland, we will ask for your consent to advertising cookies before ads start to appear. You can change your choice later through the privacy and cookie settings link at the bottom of pages with ads. To learn more, see [how Google uses data from partner sites](' + GOOGLE_PARTNERS + ').',
        ]],
        ['Children', [
          'Groups of all ages can use Woohop, and we don’t knowingly collect personal data from anyone. If a child has left an email address or other details through the form, a parent can email us to have it deleted.',
        ]],
        ['Your rights and how to reach us', [
          'To access or delete anything you sent through the form, or if you have questions about this policy, email {mail} or use our [contact form]({contact}).',
        ]],
        ['Changes', [
          'If this policy changes, we’ll update this page and the date above.',
        ]],
      ],
    },
  },

  de: {
    seoTitle: 'Über uns | Woohop – kostenlose Gruppenspiele und Eisbrecher',
    seoDesc: 'Woohop ist eine kostenlose Website mit Gruppenspielen und Eisbrechern direkt im Browser – ohne Anmeldung, mit Regeln und Tipps zum Anleiten, in 8 Sprachen.',
    h1: 'Über Woohop',
    lead: 'Aktivitäten leicht gemacht: Gruppenspiele, Eisbrecher und Brettspiel-Helfer, die direkt im Browser laufen.',
    storyTitle: 'Hallo, ich habe Woohop gegründet',
    story: [
      'In meinem Hauskreis in der Gemeinde leiten wir abwechselnd das Kennenlernspiel an. Das fällt nicht allen leicht: Manche Älteren tun sich schwer, die Regeln zu erklären, und manche stehen vor der Gruppe und wissen nicht, wie es weitergeht.',
      'Da dachte ich mir: Wenn das Handy die Regeln erklärt, die Fragen stellt und die Zeit stoppt, kann das jeder. So hat Woohop angefangen.',
      'Deshalb kannst du die Spiele hier einfach öffnen und loslegen, und die Regeln sind so geschrieben, dass du sie nur vorlesen musst. Das passt auch für den Unterricht, Teamevents und Treffen mit Freunden. Dazu gibt es Helfer für Spieleabende, etwa einen Sprecher für Avalon und ein Metronom.',
      'Ich möchte, dass das Anleiten leichtfällt und niemand nervös sein muss. Und noch mehr wünsche ich mir, dass ihr euch danach ein bisschen besser kennt und mehr zu erzählen habt.',
      'Mein Ziel sind 100 Spiele. Hast du Woohop schon mit deiner Gruppe ausprobiert? Dann schreib mir unten, wie es war!',
    ],
    contactHeading: 'Kontakt',
    contactLead: 'Du möchtest ein Spiel vorschlagen, hast einen Fehler gefunden oder eine Idee? Schreib uns – wir lesen jede Nachricht.',
    mailLead: 'Oder schreib uns direkt eine E-Mail:',
    threadsLead: 'Neue Spiele gibt’s auf Threads:',
    form: {
      type: 'Worum geht es?',
      types: { recommend: 'Spiel vorschlagen', idea: 'Feedback', collab: 'Kooperation', other: 'Sonstiges' },
      game: 'Welches Spiel? (optional)',
      gameNone: 'Kein bestimmtes',
      gameSearch: 'Tippen, um ein Spiel zu finden, z. B. „Bombe“',
      gameNoMatch: 'Kein passendes Spiel',
      gameSite: 'Die Website allgemein',
      message: 'Nachricht',
      placeholders: {
        recommend: 'Wie heißt das Spiel, wie wird es gespielt und für wie viele Personen?',
        idea: 'Etwas kaputt oder verbesserungswürdig? Bei einem Fehler: welche Seite, was ist passiert, Handy oder Computer?',
        collab: 'Erzähl kurz, wer du bist und was du vorhast',
        other: 'Was du uns sagen möchtest',
      },
      email: 'Deine E-Mail (optional)',
      emailHelp: 'Nur wenn du eine Antwort möchtest. Wir nutzen sie für nichts anderes.',
      send: 'Senden',
      sending: 'Wird gesendet …',
      sentTitle: 'Angekommen – danke!',
      sentDesc: 'Wir lesen es aufmerksam. Wenn du eine E-Mail angegeben hast, antworten wir bei Bedarf.',
      again: 'Noch eine Nachricht',
      errMessage: 'Bitte schreib mindestens 5 Zeichen.',
      errEmail: 'Die E-Mail-Adresse sieht nicht richtig aus.',
      errRate: 'Zu viele Nachrichten – bitte versuch es in einer Minute noch einmal.',
      errServer: 'Senden fehlgeschlagen. Bitte versuch es später noch einmal oder schreib uns eine E-Mail.',
      privacyNote: 'Mit dem Senden stimmst du zu, dass wir die Nachricht gemäß unserer {link} behandeln.',
    },
    privacy: {
      seoTitle: 'Datenschutzerklärung | Woohop',
      seoDesc: 'Wie Woohop mit deinen Daten umgeht: keine Anmeldung, keine personenbezogenen Daten. Anonyme Statistik mit Google Analytics; Spielräume werden nach 3 Stunden Inaktivität gelöscht.',
      h1: 'Datenschutzerklärung',
      updated: 'Zuletzt aktualisiert: 1. Januar 2027',
      lead: 'Woohop (www.vibeweb100.com) ist eine kostenlose Website mit Gruppenspielen und Eisbrechern. Hier erklären wir, mit welchen Daten wir in Berührung kommen, wie wir sie nutzen und welche Möglichkeiten du hast.',
      sections: [
        ['Derzeit keine Anmeldung', [
          'Für Woohop brauchst du derzeit kein Konto, und wir fragen nicht nach Name, Telefonnummer, Adresse oder anderen Angaben, die dich identifizieren. Falls wir künftig Benutzerkonten anbieten, ist die Anmeldung freiwillig – und wir aktualisieren diese Seite vorher und erklären, welche Daten wir erheben und wie wir sie nutzen.',
        ]],
        ['Was du in Spielen eingibst', [
          'Raumspiele, die auf mehreren Handys gespielt werden (z. B. {rooms}), speichern die eingegebenen Spitznamen und Antworten vorübergehend auf unserem Server, damit die anderen im Raum sie sehen. **Ein Raum wird nach 3 Stunden ohne Aktivität vollständig gelöscht**; wir behalten keine weitere Kopie.',
          'Spiele mit einem oder ohne Handy sowie die Brettspiel-Tools laufen auf deinem Gerät – deine Eingaben werden nicht an einen Server gesendet (Ausnahme: „Freunden ein Geräusch schicken“ bei „Geräusche nachmachen“, siehe unten).',
        ]],
        ['Kontaktformular', [
          'Was du über „Kontakt“ sendest, und eine E-Mail-Adresse, die du freiwillig angibst, landen in unserem Postfach. Wir nutzen sie nur, um dir zu antworten und die Seite zu verbessern – nie für Werbung und ohne Weitergabe an andere.',
        ]],
        ["Geschenk-Initialen: E-Mail und Wünsche", [
          "Bei Geschenk-Initialen wird vor der Feier gewünscht und am Tag selbst aufgelöst. Deshalb bleiben die Daten einer Runde (Spitznamen, Wünsche, Tipps und wer wen gezogen hat) **30 Tage** auf unserem Server und werden dann automatisch gelöscht.",
          "Wenn du freiwillig eine E-Mail-Adresse angibst, schicken wir dir damit deinen Hinweis zum Einkaufen, das Ergebnis und den Link für die Spielleitung. Die Mails werden über Google (Gmail und Apps Script) verschickt. Deine Adresse wird außerdem auf unserem Server und in einer Google-Tabelle gespeichert und bleibt auch nach dem Löschen der Runde erhalten; Neuigkeiten zu neuen Spielen bekommt nur, wer „Auch Neuigkeiten zu neuen Woohop-Spielen erhalten“ angehakt hat.",
          "Die Wünsche aller (Geschenk und Buchstaben-Hinweis, **ohne Spitznamen und E-Mail**) bewahren wir anonym als Ideen für andere auf.",
          "Möchtest du deine E-Mail-Adresse löschen lassen, schreib an {mail}.",
        ]],
        ['Geräusche nachmachen: Aufnahmen und E-Mail', [
          'Beim normalen Spiel werden Aufnahmen nur auf deinem Gerät verarbeitet und nicht hochgeladen. Nur wenn du „Freunden ein Geräusch schicken“ nutzt, speichern wir auf unserem Server: das vorgegebene Geräusch (deine Aufnahme oder die 5 Sekunden, die du aus einer Audio- oder Videodatei gewählt hast), das Bild dazu oder ein Standbild aus dem Video, Spitznamen, Punkte und Aufnahmen, die du für alle freigibst. Das Video selbst wird nicht hochgeladen. Bilder werden vorher auf deinem Gerät verkleinert, dabei fallen Angaben wie der Aufnahmeort weg.',
          'Solange ein Geräusch nicht für alle freigegeben ist, sieht nur, wer den Link hat, das Geräusch und die Rangliste; wir listen sie nirgends öffentlich auf. **Nach 30 Tagen wird alles automatisch gelöscht**, und wer das Geräusch vorgegeben hat, kann es auch früher löschen. Stimmt etwas nicht, nutze „Geräusch melden“ auf der Seite.',
          'Wer ein Geräusch vorgibt, kann es für alle freigeben. Dann kann es jeder zufällig bekommen, sieht Ton, Bild, Spitznamen und Rangliste und hört die Aufnahmen, deren Freigabe die Mitspielenden zugestimmt haben. **Freigegebene Geräusche haben kein Ablaufdatum und bleiben online**, bis sie zurückgezogen (dann nach weiteren 30 Tagen gelöscht) oder gelöscht werden. Aufnahmen, die Freunde vor der Freigabe hinterlassen haben, werden vorher gelöscht; nur Spitznamen und Punkte bleiben. Gemeldete Geräusche sind nicht mehr für alle freigegeben. Um eine Aufnahme zurückzunehmen, entferne das Häkchen und spiel noch einmal oder schreib an {mail}.',
          'Wenn du freiwillig eine E-Mail-Adresse angibst, schicken wir dir damit deine Aufnahme. Die Mails werden über Google (Gmail und Apps Script) mit der Aufnahme im Anhang verschickt. Deine Adresse wird außerdem in unserer Google-Tabelle gespeichert und bleibt auch nach dem Löschen des Geräuschs erhalten; Neuigkeiten zu neuen Spielen bekommt nur, wer „Auch Neuigkeiten zu neuen Woohop-Spielen erhalten“ angehakt hat. Möchtest du deine E-Mail-Adresse löschen lassen, schreib an {mail}.',
        ]],
        ['Browserspeicher und Cookies', [
          'Wir nutzen den lokalen Speicher deines Browsers und ein Cookie namens web100_lang, um Sprache, hellen oder dunklen Modus und Spieleinstellungen zu speichern. Diese bleiben auf deinem Gerät und dienen nicht dazu, dich zu verfolgen.',
        ]],
        ['Nutzungsstatistik (Google Analytics)', [
          'Wir verwenden Google Analytics 4, um zu verstehen, wie die Seite genutzt wird – welche Seiten aufgerufen werden, mit welchem Gerätetyp, ungefähr aus welchem Land oder welcher Region und welche Schaltflächen in Spielen gedrückt werden. Das sind anonyme Statistiken, die uns bei Verbesserungen helfen.',
          'Google Analytics setzt Cookies in deinem Browser. Wie Google diese Daten nutzt, erfährst du in [Googles Erklärung](' + GOOGLE_PARTNERS + '). Zum Widerspruch kannst du das [Browser-Add-on zur Deaktivierung von Google Analytics](' + GA_OPTOUT + ') installieren.',
        ]],
        ['Hosting und weitere Dienste', [
          'Website und Spielserver werden von Cloudflare bereitgestellt, Schriften von Google Fonts geladen. Aus Sicherheits- und Betriebsgründen speichern diese Dienste übliche Verbindungsdaten (z. B. IP-Adresse und Browsertyp); wir nutzen sie nicht, um dich zu identifizieren.',
        ]],
        ['Werbung', [
          'Woohop ist kostenlos. Die Kosten der Website decken wir mit Werbung über Google AdSense. Sie erscheint auf Seiten zum Lesen, etwa bei Spielregeln und Ratgebern, auf den Seiten unserer Spielhelfer und bei einigen Spielen auf dem Bildschirm mit der Spielerklärung vor dem Start. **Während des Spielens gibt es keine Werbung.**',
          'Drittanbieter, einschließlich Google, verwenden Cookies, um Anzeigen auf Grundlage deiner früheren Besuche auf dieser oder anderen Websites zu schalten. Mithilfe von Werbe-Cookies können Google und seine Partner dir Anzeigen auf Grundlage deiner Besuche auf dieser und anderen Websites im Internet zeigen. Dabei können diese Anbieter deine IP-Adresse, Angaben zu Browser und Gerät sowie die aufgerufenen Seiten erhalten.',
          '**Du kannst personalisierte Werbung deaktivieren**: in den [Google-Werbeeinstellungen](' + GOOGLE_ADS_SETTINGS + ') oder für andere Anbieter auf [aboutads.info](' + ABOUT_ADS + '). Du siehst dann weiterhin Werbung, sie wird aber nicht mehr anhand deines Surfverhaltens ausgewählt.',
          'Spitznamen, Aufgaben und Antworten, die du in Spielen eingibst, sowie E-Mail-Adressen, die du uns hinterlässt, geben wir nicht an Werbeanbieter weiter. Im Europäischen Wirtschaftsraum, im Vereinigten Königreich und in der Schweiz fragen wir dich nach deiner Einwilligung in Werbe-Cookies, bevor Werbung erscheint. Deine Auswahl kannst du später über den Link zu den Datenschutz- und Cookie-Einstellungen ganz unten auf Seiten mit Werbung ändern. Mehr dazu: [Wie Google Daten von Partner-Websites verwendet](' + GOOGLE_PARTNERS + ').',
        ]],
        ['Kinder', [
          'Gruppen jeden Alters können Woohop nutzen, und wir erheben wissentlich von niemandem personenbezogene Daten. Hat ein Kind über das Formular eine E-Mail-Adresse oder andere Angaben hinterlassen, können Eltern uns schreiben, damit wir sie löschen.',
        ]],
        ['Deine Rechte und Kontakt', [
          'Wenn du Auskunft über deine Angaben aus dem Formular möchtest, sie löschen lassen willst oder Fragen zu dieser Erklärung hast, schreib an {mail} oder nutze unser [Kontaktformular]({contact}).',
        ]],
        ['Änderungen', [
          'Ändert sich diese Erklärung, aktualisieren wir diese Seite und das Datum oben.',
        ]],
      ],
    },
  },

  fr: {
    seoTitle: 'À propos | Woohop – jeux de groupe et brise-glace gratuits',
    seoDesc: 'Woohop est un site gratuit de jeux de groupe et de brise-glace jouables dans le navigateur, sans inscription, avec règles et conseils d’animation, en 8 langues.',
    h1: 'À propos de Woohop',
    lead: 'Rendre l’animation simple : jeux de groupe, brise-glace et outils pour jeux de société, directement dans le navigateur.',
    storyTitle: 'Bonjour, c’est moi qui ai créé Woohop',
    story: [
      'Dans mon petit groupe d’église, chacun anime le brise-glace à tour de rôle. Ce n’est pas facile pour tout le monde : certains anciens ont du mal à expliquer les règles, et d’autres, une fois devant le groupe, ne savent plus quoi faire ensuite.',
      'Je me suis dit que si un téléphone pouvait expliquer les règles, poser les questions et chronométrer, tout le monde pourrait animer. C’est comme ça que Woohop a commencé.',
      'Ici, les jeux se lancent dès qu’on les ouvre, et les règles sont écrites pour être lues à voix haute. Ils conviennent aussi aux cours, aux événements d’équipe et aux soirées entre amis. Il y a également des outils pour les jeux de société, comme un narrateur vocal pour Avalon et un métronome.',
      'Je voudrais qu’animer soit simple, sans stress. Et surtout, qu’à la fin, on se connaisse un peu mieux et qu’on ait plus de choses à se dire.',
      'Mon objectif : créer 100 jeux. Si vous avez déjà animé un groupe avec Woohop, racontez-moi ci-dessous comment ça s’est passé !',
    ],
    contactHeading: 'Nous contacter',
    contactLead: 'Vous voulez proposer un jeu, vous avez trouvé un bug ou vous avez une idée ? Dites-le-nous : nous lisons chaque message.',
    mailLead: 'Ou écrivez-nous directement :',
    threadsLead: 'Suivez les nouveaux jeux sur Threads :',
    form: {
      type: 'De quoi s’agit-il ?',
      types: { recommend: 'Proposer un jeu', idea: 'Suggestion', collab: 'Partenariat', other: 'Autre' },
      game: 'Quel jeu ? (facultatif)',
      gameNone: 'Aucun en particulier',
      gameSearch: 'Tape pour trouver un jeu, ex. « bombe »',
      gameNoMatch: 'Aucun jeu trouvé',
      gameSite: 'Le site en général',
      message: 'Message',
      placeholders: {
        recommend: 'Comment s’appelle le jeu, comment y joue-t-on, à combien ?',
        idea: 'Quelque chose ne marche pas ou pourrait être mieux ? Pour un bug : quelle page, que s’est-il passé, téléphone ou ordinateur ?',
        collab: 'Présentez-vous en quelques mots et dites-nous ce que vous imaginez',
        other: 'Tout ce que vous voulez nous dire',
      },
      email: 'Votre e-mail (facultatif)',
      emailHelp: 'Seulement si vous souhaitez une réponse. Nous ne l’utiliserons pour rien d’autre.',
      send: 'Envoyer',
      sending: 'Envoi…',
      sentTitle: 'Bien reçu, merci !',
      sentDesc: 'Nous allons le lire attentivement. Si vous avez laissé un e-mail, nous vous répondrons si besoin.',
      again: 'Écrire un autre message',
      errMessage: 'Écrivez au moins 5 caractères.',
      errEmail: 'L’adresse e-mail ne semble pas valide.',
      errRate: 'Trop de messages : réessayez dans une minute.',
      errServer: 'L’envoi a échoué. Réessayez plus tard ou écrivez-nous directement.',
      privacyNote: 'En envoyant ce message, vous acceptez qu’il soit traité conformément à notre {link}.',
    },
    privacy: {
      seoTitle: 'Politique de confidentialité | Woohop',
      seoDesc: 'Comment Woohop traite vos données : pas d’inscription ni de données personnelles. Statistiques anonymes avec Google Analytics ; les salles de jeu sont supprimées après 3 heures d’inactivité.',
      h1: 'Politique de confidentialité',
      updated: 'Dernière mise à jour : 1er janvier 2027',
      lead: 'Woohop (www.vibeweb100.com) est un site gratuit de jeux de groupe et de brise-glace. Cette page explique quelles données nous rencontrons, comment nous les utilisons et quels choix vous avez.',
      sections: [
        ['Pas d’inscription pour l’instant', [
          'Aucun compte n’est nécessaire pour utiliser Woohop aujourd’hui, et nous ne demandons ni votre nom, ni votre numéro de téléphone, ni votre adresse, ni aucune information permettant de vous identifier. Si nous proposons un jour des comptes, l’inscription sera facultative, et nous mettrons d’abord cette page à jour pour expliquer quelles données nous collectons et comment nous les utilisons.',
        ]],
        ['Ce que vous saisissez dans les jeux', [
          'Les jeux en salle joués sur plusieurs téléphones (comme {rooms}) conservent temporairement sur notre serveur les pseudos et réponses saisis, pour que les autres joueurs de la salle puissent les voir. **Une salle est entièrement supprimée après 3 heures sans activité**, et nous n’en gardons aucune copie.',
          'Les jeux à un seul téléphone ou sans téléphone, ainsi que les outils pour jeux de société, fonctionnent sur votre appareil : rien de ce que vous saisissez n’est envoyé à un serveur (sauf « Envoie un son à tes amis » dans Imite le son, expliqué plus bas).',
        ]],
        ['Formulaire de contact', [
          'Ce que vous envoyez via « Nous contacter », et l’adresse e-mail que vous choisissez éventuellement de laisser, arrivent dans notre boîte mail. Nous les utilisons uniquement pour vous répondre et améliorer le site : jamais à des fins marketing, et jamais transmis à des tiers.',
        ]],
        ["Initiales cadeau : e-mail et souhaits", [
          "Dans Initiales cadeau, chacun écrit son souhait avant la fête et tout est révélé le jour J. Les données de la partie (pseudos, souhaits, indices et qui a tiré qui) restent donc **30 jours** sur notre serveur, puis sont supprimées automatiquement.",
          "Si vous laissez volontairement un e-mail, nous l’utilisons pour vous envoyer l’indice du cadeau à acheter, les résultats et le lien de l’organisateur. Les e-mails sont envoyés via Google (Gmail et Apps Script). Votre adresse est aussi enregistrée sur notre serveur et dans une feuille Google Sheets, et elle est conservée après la suppression de la partie ; seules les personnes qui cochent « Recevoir aussi les nouveautés des jeux Woohop » reçoivent nos nouveautés.",
          "Les souhaits de chacun (le cadeau et ses initiales, **sans pseudo ni e-mail**) sont conservés anonymement comme idées pour d’autres joueurs.",
          "Pour faire supprimer votre e-mail, écrivez à {mail}.",
        ]],
        ['Imite le son : enregistrements et e-mail', [
          'Dans le jeu normal, les enregistrements sont traités uniquement sur votre appareil et ne sont pas envoyés. Seulement si vous utilisez « Envoie un son à tes amis », nous conservons sur notre serveur : le son proposé (votre enregistrement ou les 5 secondes choisies dans un audio ou une vidéo), son image ou une image tirée de la vidéo, les pseudos, les scores et les imitations que vous acceptez de faire écouter. La vidéo elle-même n’est jamais envoyée. Les images sont d’abord réduites sur votre appareil, ce qui retire aussi des informations comme le lieu de la prise de vue.',
          'Tant qu’un son n’est pas rendu public, seules les personnes qui ont le lien voient le son et son classement ; nous ne les affichons dans aucune liste publique. **Tout est supprimé automatiquement au bout de 30 jours**, et la personne qui a créé le son peut le supprimer avant. En cas de problème, utilisez « Signaler ce son » sur la page.',
          'La personne qui a créé un son peut choisir de l’ajouter aux sons publics. Tout le monde peut alors tomber dessus au hasard, voir le son, l’image, les pseudos et le classement, et écouter les imitations que les joueurs ont accepté de partager. **Les sons publics n’ont pas de date limite et restent en ligne** jusqu’à ce que leur auteur les retire (ils sont alors supprimés après 30 jours de plus) ou les supprime. Les enregistrements laissés par des amis avant la publication sont d’abord supprimés ; seuls les pseudos et les scores restent. Un son signalé est retiré des sons publics. Pour retirer un enregistrement, décochez la case et rejouez, ou écrivez à {mail}.',
          'Si vous laissez volontairement un e-mail, nous l’utilisons pour vous envoyer l’audio. Les e-mails sont envoyés via Google (Gmail et Apps Script), avec l’audio en pièce jointe. Votre adresse est aussi enregistrée dans notre feuille Google Sheets et conservée après la suppression du son ; seules les personnes qui cochent « Recevoir aussi les nouveautés des jeux Woohop » reçoivent nos nouveautés. Pour faire supprimer votre e-mail, écrivez à {mail}.',
        ]],
        ['Stockage du navigateur et cookies', [
          'Nous utilisons le stockage local de votre navigateur et un cookie nommé web100_lang pour mémoriser votre langue, le mode clair ou sombre et les réglages des jeux. Ils restent sur votre appareil et ne servent pas à vous suivre.',
        ]],
        ['Statistiques d’utilisation (Google Analytics)', [
          'Nous utilisons Google Analytics 4 pour comprendre comment le site est utilisé : pages ouvertes, type d’appareil, pays ou région approximatifs, et boutons utilisés dans les jeux. Ce sont des statistiques anonymes qui nous aident à décider quoi améliorer.',
          'Google Analytics dépose des cookies dans votre navigateur. Pour savoir comment Google utilise ces données, consultez [les explications de Google](' + GOOGLE_PARTNERS + '). Pour vous y opposer, vous pouvez installer le [module de désactivation de Google Analytics](' + GA_OPTOUT + ').',
        ]],
        ['Hébergement et autres services', [
          'Le site et les serveurs de jeu sont fournis par Cloudflare, et les polices sont chargées depuis Google Fonts. Pour des raisons de sécurité et d’exploitation, ces services conservent des journaux de connexion classiques (adresse IP, type de navigateur…) ; nous ne les utilisons pas pour vous identifier.',
        ]],
        ['Publicité', [
          'Woohop est gratuit, et des publicités Google AdSense aident à couvrir les frais du site. Elles s’affichent sur les pages à lire, comme les règles des jeux et les guides, sur les pages des outils de soirée jeux, ainsi que sur l’écran des règles affiché avant le début de certains jeux. **Aucune publicité n’apparaît pendant une partie.**',
          'Des fournisseurs tiers, dont Google, utilisent des cookies pour diffuser des annonces en fonction de vos visites précédentes sur ce site ou sur d’autres sites. Grâce aux cookies publicitaires, Google et ses partenaires peuvent vous présenter des annonces en fonction de vos visites sur ce site et sur d’autres sites Internet. Ces fournisseurs peuvent alors recevoir votre adresse IP, des informations sur votre navigateur et votre appareil, ainsi que les pages consultées.',
          '**Vous pouvez désactiver les annonces personnalisées** dans les [paramètres des annonces Google](' + GOOGLE_ADS_SETTINGS + '), ou sur [aboutads.info](' + ABOUT_ADS + ') pour les autres fournisseurs. Vous verrez toujours des publicités, mais elles ne seront plus choisies selon votre navigation.',
          'Nous ne transmettons aux annonceurs ni les pseudos, sujets et réponses que vous saisissez dans les jeux, ni l’adresse e-mail que vous nous laissez. Si vous vous trouvez dans l’Espace économique européen, au Royaume-Uni ou en Suisse, nous vous demanderons votre consentement aux cookies publicitaires avant l’affichage des publicités. Vous pourrez modifier votre choix à l’aide du lien vers les paramètres de confidentialité et des cookies, en bas des pages contenant des publicités. Pour en savoir plus : [comment Google utilise les données des sites partenaires](' + GOOGLE_PARTNERS + ').',
        ]],
        ['Enfants', [
          'Des groupes de tous âges peuvent utiliser Woohop, et nous ne collectons sciemment de données personnelles auprès de personne. Si un enfant a laissé une adresse e-mail ou d’autres informations via le formulaire, un parent peut nous écrire pour les faire supprimer.',
        ]],
        ['Vos droits et comment nous joindre', [
          'Pour consulter ou supprimer ce que vous avez envoyé via le formulaire, ou pour toute question sur cette politique, écrivez à {mail} ou utilisez notre [formulaire de contact]({contact}).',
        ]],
        ['Modifications', [
          'Si cette politique change, nous mettrons à jour cette page et la date ci-dessus.',
        ]],
      ],
    },
  },

  ja: {
    seoTitle: 'Woohopについて｜無料のレクリエーション・アイスブレイクゲーム',
    seoDesc: 'Woohopは、ブラウザですぐ遊べる無料のレクリエーション・アイスブレイクゲームのサイトです。登録不要、どのゲームにもルールと進行のコツつき、8言語対応。',
    h1: 'Woohopについて',
    lead: '場を回すのをもっとかんたんに。ブラウザですぐ遊べるレクリエーション、アイスブレイク、ボードゲームの便利ツール。',
    storyTitle: 'はじめまして。Woohopをつくっている者です',
    story: [
      '私が通う教会の小さなグループでは、アイスブレイクの進行を順番に担当しています。でも、みんなが得意なわけではありません。ルールの説明が苦手な年配の方もいれば、前に立つと次に何をすればいいかわからなくなる人もいます。',
      'スマホがルールを説明して、お題を出して、時間も計ってくれたら、誰でも進行できるのに。そう思ったのがWoohopの始まりです。',
      'だから、ここのゲームは開けばすぐに遊べて、ルールもそのまま読み上げられる言葉で書いています。授業や社内イベント、友だちとの集まりにもどうぞ。アヴァロンの音声進行やメトロノームなど、ボードゲームに役立つツールもあります。',
      '司会の人には、緊張せず気楽に進めてほしい。そして遊び終わったあと、みんながお互いを少し知って、話すことが増えていたらうれしいです。',
      '目標はゲームを100個つくること。Woohopを使ってみた方は、どうだったか、ぜひ下のフォームから教えてください。',
    ],
    contactHeading: 'お問い合わせ',
    contactLead: 'おすすめのゲーム、不具合、改善のアイデアなど、なんでも教えてください。すべて目を通しています。',
    mailLead: 'メールでも受け付けています：',
    threadsLead: '新しいゲームの情報はThreadsで：',
    form: {
      type: 'お問い合わせの種類',
      types: { recommend: 'ゲームの提案', idea: '改善の提案', collab: '協業のご相談', other: 'その他' },
      game: '関係するゲーム（任意）',
      gameNone: 'とくになし',
      gameSearch: 'ゲーム名を入力して検索（例：爆弾）',
      gameNoMatch: '見つかりませんでした',
      gameSite: 'サイト全体',
      message: '内容',
      placeholders: {
        recommend: 'ゲームの名前、遊び方、何人向けか教えてください',
        idea: '不具合や、もっとよくできるところはありますか？不具合なら、どのページで何が起きたか、スマホかパソコンかも教えてください。',
        collab: 'かんたんな自己紹介と、ご相談の内容',
        other: 'なんでもどうぞ',
      },
      email: 'メールアドレス（任意）',
      emailHelp: '返信がほしい場合のみ。返信以外には使いません。',
      send: '送信する',
      sending: '送信中…',
      sentTitle: '受け取りました。ありがとうございます！',
      sentDesc: 'しっかり読ませていただきます。メールアドレスをいただいた場合は、必要に応じて返信します。',
      again: 'もう一件書く',
      errMessage: '5文字以上で書いてください。',
      errEmail: 'メールアドレスの形式が正しくないようです。',
      errRate: '送信回数が多すぎます。1分ほどしてからお試しください。',
      errServer: '送信できませんでした。時間をおいて試すか、メールでご連絡ください。',
      privacyNote: '送信すると、{link}に沿ってこのメッセージを取り扱うことに同意したものとみなします。',
    },
    privacy: {
      seoTitle: 'プライバシーポリシー｜Woohop',
      seoDesc: 'Woohopでのデータの取り扱いについて。登録不要で個人情報は集めません。Google Analyticsで匿名の統計をとり、ゲームのルームは3時間操作がないと削除されます。',
      h1: 'プライバシーポリシー',
      updated: '最終更新日：2027年1月1日',
      lead: 'Woohop（www.vibeweb100.com）は、無料のレクリエーション・アイスブレイクゲームのサイトです。このページでは、私たちが扱うデータ、その使い道、あなたが選べることを説明します。',
      sections: [
        ['現在、登録は不要です', [
          '現在、Woohopの利用にアカウントは必要なく、名前、電話番号、住所など、あなたを特定できる情報をお願いすることもありません。今後会員機能を設ける場合も登録は任意とし、その前にこのページを更新して、集める情報と使い道をお知らせします。',
        ]],
        ['ゲームで入力した内容', [
          '複数のスマホで遊ぶルーム型のゲーム（{rooms}など）では、入力したニックネームと回答を、同じルームの人に表示するためにサーバーに一時保存します。**ルームは3時間操作がないとまるごと削除され**、ほかに保存することはありません。',
          '1台のスマホで遊ぶゲーム、スマホなしのゲーム、ボードゲームのツールはあなたの端末の中で動いていて、入力内容がサーバーに送られることはありません（声真似ゲームの「友だちに出題」は例外です。下の説明をご覧ください）。',
        ]],
        ['お問い合わせフォーム', [
          '「お問い合わせ」から送られた内容と、任意で入力されたメールアドレスは、私たちのメールボックスに届きます。返信とサイトの改善にだけ使い、宣伝に使ったり第三者に提供したりすることはありません。',
        ]],
        ["頭文字プレゼント当てのメールアドレスとお題", [
          "頭文字プレゼント当ては、パーティーの前にお題を出して当日に発表するゲームなので、イベントのデータ（ニックネーム、お題、ヒント、誰が誰のお題を引いたか）はサーバーに **30 日間** 保存され、その後自動で削除されます。",
          "任意で入力したメールアドレスは、用意するプレゼントのお題、最後の結果、主催者用 URL を送るために使います。メールは Google（Gmail と Apps Script）から送信されます。メールアドレスは当サーバーと Google スプレッドシートにも記録され、イベント削除後も残ります。新しいゲームのお知らせは「Woohop の新しいゲームのお知らせも受け取る」にチェックした方にだけ送ります。",
          "みんなのお題（ほしいプレゼントと頭文字。**ニックネームとメールアドレスは含みません**）は、ほかの人がお題を考えるときの参考として匿名で保存します。",
          "メールアドレスの削除をご希望の場合は {mail} までご連絡ください。",
        ]],
        ['声真似ゲームの録音とメールアドレス', [
          'ふつうに遊ぶ場合、録音はあなたの端末の中だけで処理し、アップロードしません。「友だちに出題」を使ったときだけ、お題の音（録音、または音声・動画から選んだ5秒）、お題の画像または動画の1コマ、ニックネーム、点数、みんなに聞かせることに同意した声真似の録音をサーバーに保存します。動画そのものはアップロードしません。画像はアップロード前に端末の中で縮小し、撮影場所などの情報を取り除きます。',
          '「みんなのお題」に入れていないお題とランキングを見られるのはリンクを知っている人だけで、私たちが一覧として公開することはありません。**30日後にお題ごと自動で削除**され、出題した人が先に削除することもできます。問題のあるお題は、ページの「このお題を通報」からお知らせください。',
          '出題した人は、お題を「みんなのお題」に入れることができます。その場合、だれにでもランダムで出題され、お題の音、画像、ニックネーム、ランキングが見えるほか、挑戦した人が公開に同意した録音も聞けます。**公開したお題に保存期限はなく**、出題した人が取り下げる（その後さらに30日で削除）か削除するまで残ります。公開前に友だちが残した録音は先に削除し、ニックネームと点数だけを残します。通報されたお題は「みんなのお題」から外します。録音を取り消したい場合は、チェックを外してもう一度挑戦するか、{mail} までご連絡ください。',
          '任意で入力したメールアドレスは、音声ファイルをあなた自身に送るために使います。メールは Google（Gmail と Apps Script）から音声ファイルを添付して送信されます。メールアドレスは Google スプレッドシートにも記録され、お題の削除後も残ります。新しいゲームのお知らせは「Woohop の新しいゲームのお知らせも受け取る」にチェックした方にだけ送ります。メールアドレスの削除を希望する場合は {mail} までご連絡ください。',
        ]],
        ['ブラウザの保存領域とCookie', [
          '言語、ライト／ダークモード、ゲームの設定を覚えておくために、ブラウザのローカルストレージと「web100_lang」という名前のCookieを使います。これらはあなたの端末の中だけにあり、あなたを追跡するためには使いません。',
        ]],
        ['利用状況の統計（Google Analytics）', [
          'サイトの使われ方を知るために Google Analytics 4 を使っています。開かれたページ、端末の種類、おおよその国や地域、ゲームで押されたボタンなどの匿名の統計で、どのゲームを改善するか決めるのに役立てています。',
          'Google Analytics はブラウザにCookieを設定します。Googleによるデータの使われ方は[Googleの説明](' + GOOGLE_PARTNERS + ')をご覧ください。計測を止めたい場合は、[Google アナリティクス オプトアウト アドオン](' + GA_OPTOUT + ')を使えます。',
        ]],
        ['ホスティングとそのほかのサービス', [
          'サイトとゲームのサーバーは Cloudflare、フォントは Google Fonts から提供されています。これらのサービスは、セキュリティと運用のために一般的な接続記録（IPアドレス、ブラウザの種類など）を残しますが、私たちがそれを使ってあなたを特定することはありません。',
        ]],
        ['広告', [
          'Woohopは無料で遊べます。サイトの運営費をまかなうため、Google AdSense の広告を掲載しています。広告を表示するのは、遊び方や記事など読むためのページ、ボドゲお助けツールのページ、一部のゲームで開始前に表示されるルール説明の画面です。**ゲームのプレイ中に広告は出ません。**',
          'Google を含む第三者配信事業者は、Cookieを使って、あなたが過去にこのサイトやほかのサイトにアクセスした際の情報にもとづいて広告を配信します。Google が広告Cookieを使うことにより、Google とそのパートナーは、このサイトやほかのサイトへのアクセス情報にもとづいた広告を表示できます。その際、これらの事業者がIPアドレス、ブラウザや端末の情報、閲覧したページの情報を取得することがあります。',
          '**パーソナライズ広告はオフにできます**。[Google の広告設定](' + GOOGLE_ADS_SETTINGS + ')で変更するか、[aboutads.info](' + ABOUT_ADS + ')でほかの事業者のパーソナライズ広告を無効にしてください。オフにしても広告は表示されますが、閲覧履歴にもとづいて選ばれることはなくなります。',
          'ゲームで入力したニックネーム、お題、回答や、あなたが残したメールアドレスを、私たちが広告事業者に渡すことはありません。欧州経済領域、英国、スイスからアクセスしている場合は、広告の表示を始める前に、広告Cookieの使用に同意するかどうかをおたずねします。あとから選択を変えるには、広告のあるページの一番下にあるプライバシーとCookieの設定を開いてください。くわしくは [Google によるパートナーサイトのデータの使い方](' + GOOGLE_PARTNERS + ')をご覧ください。',
        ]],
        ['お子さまについて', [
          'Woohopはあらゆる年代のグループで使えますが、私たちが意図して個人情報を集めることはありません。お子さまがフォームでメールアドレスなどを送ってしまった場合は、保護者の方からご連絡いただければ削除します。',
        ]],
        ['あなたの権利と連絡先', [
          'フォームで送った内容の確認や削除、このポリシーについてのご質問は、{mail} へのメール、または[お問い合わせフォーム]({contact})からご連絡ください。',
        ]],
        ['ポリシーの変更', [
          'このポリシーを変更した場合は、このページと上の日付を更新します。',
        ]],
      ],
    },
  },

  ko: {
    seoTitle: 'Woohop 소개 | 무료 레크리에이션·아이스브레이킹 게임',
    seoDesc: 'Woohop은 브라우저에서 바로 즐기는 무료 레크리에이션·아이스브레이킹 게임 사이트입니다. 가입 없이, 모든 게임에 규칙과 진행 팁을 담았고 8개 언어를 지원합니다.',
    h1: 'Woohop 소개',
    lead: '모임 진행을 더 쉽게. 브라우저에서 바로 하는 레크리에이션, 아이스브레이킹 게임과 보드게임 도우미.',
    storyTitle: '안녕하세요, Woohop을 만든 사람입니다',
    story: [
      '저희 교회 소그룹에서는 돌아가면서 아이스브레이킹 게임을 진행해요. 그런데 모두가 잘하는 건 아니에요. 규칙 설명을 어려워하시는 어르신도 있고, 사람들 앞에 서면 다음에 뭘 해야 할지 막막해하는 분도 있어요.',
      '그래서 생각했어요. 휴대폰이 규칙을 설명하고, 문제를 내고, 시간도 재 준다면 누구나 진행할 수 있지 않을까? Woohop은 그렇게 시작됐어요.',
      '그래서 여기 게임은 열면 바로 할 수 있고, 규칙도 그대로 읽기만 하면 되게 썼어요. 수업, 회사 행사, 친구 모임에도 잘 어울려요. 아발론 음성 진행이나 메트로놈처럼 보드게임할 때 쓸 만한 도구도 있어요.',
      '진행하는 분이 긴장하지 않고 편하게 이끌 수 있으면 좋겠어요. 무엇보다 게임이 끝난 뒤에 서로를 조금 더 알게 되고, 나눌 이야기도 많아졌으면 해요.',
      '제 목표는 게임 100개를 만드는 거예요. Woohop으로 모임을 진행해 보셨다면, 어땠는지 아래에서 들려주세요!',
    ],
    contactHeading: '문의하기',
    contactLead: '추천하고 싶은 게임, 고장 난 부분, 개선 아이디어 무엇이든 알려 주세요. 모든 메시지를 읽고 있습니다.',
    mailLead: '이메일로도 보내실 수 있습니다:',
    threadsLead: '새 게임 소식은 Threads에서:',
    form: {
      type: '어떤 내용인가요?',
      types: { recommend: '게임 추천', idea: '개선 제안', collab: '제휴 문의', other: '기타' },
      game: '관련된 게임 (선택)',
      gameNone: '특정 게임 없음',
      gameSearch: '게임 이름을 입력해 찾기 (예: 폭탄)',
      gameNoMatch: '맞는 게임이 없어요',
      gameSite: '사이트 전체',
      message: '내용',
      placeholders: {
        recommend: '게임 이름, 하는 방법, 몇 명이 하기 좋은지 알려 주세요',
        idea: '고장 난 곳이나 더 좋아지면 좋을 점이 있나요? 오류라면 어느 페이지에서 무슨 일이 있었는지, 휴대폰인지 컴퓨터인지 알려 주세요.',
        collab: '간단한 소개와 제안하고 싶은 내용',
        other: '무엇이든 적어 주세요',
      },
      email: '이메일 (선택)',
      emailHelp: '답장을 받고 싶을 때만 적어 주세요. 답장 외에는 쓰지 않습니다.',
      send: '보내기',
      sending: '보내는 중…',
      sentTitle: '잘 받았습니다. 고맙습니다!',
      sentDesc: '꼼꼼히 읽어 보겠습니다. 이메일을 남기셨다면 필요할 때 답장드릴게요.',
      again: '하나 더 쓰기',
      errMessage: '5자 이상 적어 주세요.',
      errEmail: '이메일 형식이 올바르지 않은 것 같아요.',
      errRate: '너무 많이 보냈어요. 1분 뒤에 다시 시도해 주세요.',
      errServer: '보내지 못했습니다. 잠시 후 다시 시도하거나 이메일로 보내 주세요.',
      privacyNote: '보내면 이 메시지를 {link}에 따라 처리하는 데 동의하는 것으로 봅니다.',
    },
    privacy: {
      seoTitle: '개인정보 처리방침 | Woohop',
      seoDesc: 'Woohop의 데이터 처리 방식: 가입이 없고 개인정보를 수집하지 않습니다. Google Analytics로 익명 통계를 내며, 게임 방은 3시간 동안 활동이 없으면 삭제됩니다.',
      h1: '개인정보 처리방침',
      updated: '최종 업데이트: 2027년 1월 1일',
      lead: 'Woohop(www.vibeweb100.com)은 무료 레크리에이션·아이스브레이킹 게임 사이트입니다. 이 페이지에서는 저희가 다루는 데이터와 그 사용 방법, 그리고 여러분이 선택할 수 있는 것을 설명합니다.',
      sections: [
        ['현재 가입 불필요', [
          '현재 Woohop을 쓰는 데 계정은 필요 없으며, 이름, 전화번호, 주소 등 여러분을 식별할 수 있는 정보를 요구하지 않습니다. 앞으로 회원 기능을 도입하더라도 가입은 선택 사항이며, 그 전에 이 페이지를 업데이트해 어떤 정보를 수집하고 어떻게 쓰는지 알려 드리겠습니다.',
        ]],
        ['게임에서 입력한 내용', [
          '여러 휴대폰으로 하는 방 게임(예: {rooms})은 입력한 닉네임과 답을 같은 방 사람들에게 보여 주기 위해 서버에 잠시 저장합니다. **방은 3시간 동안 활동이 없으면 통째로 삭제되며**, 따로 보관하지 않습니다.',
          '휴대폰 한 대로 하거나 휴대폰 없이 하는 게임, 보드게임 도구는 여러분의 기기 안에서 실행되며, 입력한 내용이 서버로 전송되지 않습니다(소리 따라하기 게임의 「친구에게 문제 보내기」는 예외이며, 아래 설명을 참고하세요).',
        ]],
        ['문의 양식', [
          '「문의하기」로 보낸 내용과 선택해서 남긴 이메일은 저희 메일함으로 전달됩니다. 답장과 사이트 개선에만 쓰며, 마케팅에 쓰거나 다른 사람에게 제공하지 않습니다.',
        ]],
        ["초성 선물 맞히기의 이메일과 문제", [
          "초성 선물 맞히기는 모임 전에 문제를 내고 당일에 공개하는 게임이라, 이벤트 데이터(닉네임, 문제, 힌트, 누가 누구 문제를 뽑았는지)를 서버에 **30일** 동안 보관한 뒤 자동으로 삭제합니다.",
          "직접 남긴 이메일은 준비할 선물 문제, 최종 결과, 주최자 전용 링크를 보내는 데 씁니다. 메일은 Google(Gmail과 Apps Script)을 통해 발송됩니다. 이메일은 저희 서버와 Google 스프레드시트에도 기록되며 이벤트가 삭제된 뒤에도 남습니다. 새 게임 소식은 「Woohop 새 게임 소식도 받을게요」에 체크한 분에게만 보냅니다.",
          "모두가 낸 문제(받고 싶은 선물과 초성, **닉네임과 이메일 제외**)는 다른 사람이 문제를 떠올릴 때 참고하도록 익명으로 보관합니다.",
          "이메일 삭제를 원하시면 {mail}로 연락해 주세요.",
        ]],
        ['소리 따라하기 게임의 녹음과 이메일', [
          '일반 플레이의 녹음은 여러분의 기기 안에서만 처리되며 업로드되지 않습니다. 「친구에게 문제 보내기」를 쓸 때만 문제 소리(녹음 또는 오디오·동영상에서 고른 5초), 문제 그림이나 동영상의 한 장면, 닉네임, 점수, 그리고 모두에게 들려주는 데 동의한 녹음을 저희 서버에 저장합니다. 동영상 자체는 업로드되지 않으며, 그림은 업로드 전에 기기에서 크기를 줄이고 촬영 위치 등의 정보를 제거합니다.',
          '모두의 문제에 넣지 않은 문제와 순위는 링크를 아는 사람만 볼 수 있으며, 저희가 목록으로 공개하지 않습니다. **30일 뒤 문제 전체가 자동으로 삭제되며**, 문제를 낸 사람이 먼저 삭제할 수도 있습니다. 문제가 있는 내용은 페이지의 「이 문제 신고」로 알려 주세요.',
          '문제를 낸 사람은 문제를 「모두의 문제」에 넣을 수 있습니다. 그러면 누구나 랜덤으로 이 문제를 만나 소리, 그림, 닉네임, 순위를 볼 수 있고, 도전한 사람이 공개에 동의한 녹음도 들을 수 있습니다. **공개한 문제는 보관 기한이 없으며**, 문제를 낸 사람이 빼거나(그 뒤 30일 후 삭제) 삭제할 때까지 남습니다. 공개 전에 친구가 남긴 녹음은 먼저 삭제하고 닉네임과 점수만 남깁니다. 신고된 문제는 모두의 문제에서 내립니다. 녹음을 취소하려면 체크를 풀고 다시 도전하거나 {mail}으로 메일을 보내 주세요.',
          '선택해서 남긴 이메일은 음성 파일을 본인에게 보내는 데 씁니다. 메일은 Google(Gmail과 Apps Script)을 통해 음성 파일을 첨부해 발송됩니다. 이메일은 저희 Google 스프레드시트에도 기록되며 문제가 삭제된 뒤에도 남습니다. 새 게임 소식은 「Woohop 새 게임 소식도 받을게요」에 체크한 분에게만 보냅니다. 이메일 삭제를 원하면 {mail}로 연락해 주세요.',
        ]],
        ['브라우저 저장소와 쿠키', [
          '언어, 라이트/다크 모드, 게임 설정을 기억하기 위해 브라우저의 로컬 저장소와 web100_lang이라는 쿠키 하나를 사용합니다. 이 정보는 여러분의 기기에만 있으며 추적에 쓰이지 않습니다.',
        ]],
        ['이용 통계 (Google Analytics)', [
          '사이트가 어떻게 쓰이는지 알기 위해 Google Analytics 4를 사용합니다. 어떤 페이지가 열렸는지, 어떤 기기인지, 대략 어느 국가나 지역인지, 게임에서 어떤 버튼을 눌렀는지 같은 익명 통계로, 어떤 게임을 개선할지 정하는 데 씁니다.',
          'Google Analytics는 브라우저에 쿠키를 설정합니다. Google이 이 데이터를 어떻게 쓰는지는 [Google의 설명](' + GOOGLE_PARTNERS + ')에서 볼 수 있고, 수집을 원하지 않으면 [Google 애널리틱스 차단 브라우저 부가기능](' + GA_OPTOUT + ')을 설치하면 됩니다.',
        ]],
        ['호스팅과 기타 서비스', [
          '사이트와 게임 서버는 Cloudflare가, 글꼴은 Google Fonts가 제공합니다. 이 서비스들은 보안과 운영을 위해 일반적인 접속 기록(IP 주소, 브라우저 종류 등)을 남기며, 저희는 이를 여러분을 식별하는 데 쓰지 않습니다.',
        ]],
        ['광고', [
          'Woohop은 무료로 즐길 수 있으며, 사이트 운영비를 마련하기 위해 Google AdSense 광고를 게재합니다. 광고는 게임 방법이나 가이드처럼 읽는 페이지, 보드게임 도우미 페이지, 일부 게임의 시작 전 규칙 설명 화면에 표시되며, **게임을 하는 동안에는 나오지 않습니다.**',
          'Google을 포함한 제3자 광고 업체는 쿠키를 사용해, 여러분이 이전에 이 사이트나 다른 사이트를 방문한 기록을 바탕으로 광고를 게재합니다. Google은 광고 쿠키를 사용하여 Google과 파트너가 이 사이트 및 다른 사이트 방문 기록에 따라 광고를 보여 줄 수 있게 합니다. 이 과정에서 광고 업체가 IP 주소, 브라우저와 기기 정보, 방문한 페이지 정보를 받을 수 있습니다.',
          '**맞춤 광고는 끌 수 있습니다.** [Google 광고 설정](' + GOOGLE_ADS_SETTINGS + ')에서 변경하거나, [aboutads.info](' + ABOUT_ADS + ')에서 다른 업체의 맞춤 광고를 끌 수 있습니다. 꺼도 광고는 보이지만, 방문 기록을 바탕으로 고르지는 않습니다.',
          '게임에서 입력한 닉네임, 문제, 답변과 저희에게 남긴 이메일은 광고 업체에 제공하지 않습니다. 유럽 경제 지역, 영국, 스위스에서 접속하는 경우, 광고를 표시하기 전에 광고 쿠키 사용에 동의하는지 먼저 묻겠습니다. 나중에 선택을 바꾸려면 광고가 있는 페이지 맨 아래의 개인 정보 보호 및 쿠키 설정을 누르세요. 자세한 내용은 [Google이 파트너 사이트의 데이터를 사용하는 방법](' + GOOGLE_PARTNERS + ')을 확인하세요.',
        ]],
        ['어린이', [
          'Woohop은 모든 연령의 그룹이 쓸 수 있으며, 저희는 누구의 개인정보도 의도적으로 수집하지 않습니다. 아이가 양식을 통해 이메일 등을 남겼다면 보호자께서 연락 주시면 삭제하겠습니다.',
        ]],
        ['여러분의 권리와 연락처', [
          '양식으로 보낸 내용을 확인하거나 삭제하고 싶을 때, 또는 이 방침에 대해 궁금한 점이 있으면 {mail}으로 메일을 보내거나 [문의 양식]({contact})을 이용해 주세요.',
        ]],
        ['방침 변경', [
          '이 방침이 바뀌면 이 페이지와 위의 날짜를 업데이트합니다.',
        ]],
      ],
    },
  },

  es: {
    seoTitle: 'Sobre nosotros | Woohop – juegos grupales y rompehielos gratis',
    seoDesc: 'Woohop es un sitio gratuito de juegos grupales y rompehielos que se juegan en el navegador, sin registro, con reglas y consejos para animar, en 8 idiomas.',
    h1: 'Sobre Woohop',
    lead: 'Hacer fácil animar un grupo: juegos grupales, rompehielos y herramientas para juegos de mesa, directamente en el navegador.',
    storyTitle: 'Hola, yo creé Woohop',
    story: [
      'En mi grupo pequeño de la iglesia nos turnamos para dirigir el rompehielos. No a todo el mundo se le da bien: a algunas personas mayores les cuesta explicar las reglas, y hay quien se pone delante del grupo y no sabe qué hacer después.',
      'Entonces pensé: si el móvil pudiera explicar las reglas, hacer las preguntas y llevar el tiempo, cualquiera podría dirigirlo. Así empezó Woohop.',
      'Por eso los juegos de aquí funcionan nada más abrirlos, y las reglas están escritas para leerlas en voz alta tal cual. También van bien para clases, eventos de empresa y reuniones con amigos. Además hay herramientas para juegos de mesa, como un narrador por voz para Avalon y un metrónomo.',
      'Quiero que dirigir un juego sea fácil y sin nervios. Y, sobre todo, que al terminar os conozcáis un poco mejor y tengáis más de qué hablar.',
      'Mi meta es hacer 100 juegos. Si ya has usado Woohop con tu grupo, ¡cuéntame aquí abajo qué tal fue!',
    ],
    contactHeading: 'Contacto',
    contactLead: '¿Quieres sugerir un juego, encontraste algo que no funciona o tienes una idea? Cuéntanoslo: leemos todos los mensajes.',
    mailLead: 'O escríbenos directamente:',
    threadsLead: 'Sigue los juegos nuevos en Threads:',
    form: {
      type: '¿Sobre qué es?',
      types: { recommend: 'Sugerir un juego', idea: 'Sugerencia', collab: 'Colaboración', other: 'Otro' },
      game: '¿Qué juego? (opcional)',
      gameNone: 'Ninguno en concreto',
      gameSearch: 'Escribe para buscar un juego, p. ej. «bomba»',
      gameNoMatch: 'Ningún juego coincide',
      gameSite: 'El sitio en general',
      message: 'Mensaje',
      placeholders: {
        recommend: '¿Cómo se llama el juego, cómo se juega y para cuántas personas?',
        idea: '¿Algo no funciona o podría mejorar? Si es un error, dinos en qué página, qué pasó y si usabas móvil u ordenador.',
        collab: 'Cuéntanos un poco quién eres y qué tienes en mente',
        other: 'Lo que quieras decirnos',
      },
      email: 'Tu email (opcional)',
      emailHelp: 'Solo si quieres respuesta. No lo usaremos para nada más.',
      send: 'Enviar',
      sending: 'Enviando…',
      sentTitle: '¡Recibido, gracias!',
      sentDesc: 'Lo leeremos con atención. Si dejaste un email, te responderemos cuando haga falta.',
      again: 'Escribir otro',
      errMessage: 'Escribe al menos 5 caracteres.',
      errEmail: 'Ese email no parece correcto.',
      errRate: 'Demasiados mensajes: vuelve a intentarlo en un minuto.',
      errServer: 'No se pudo enviar. Inténtalo más tarde o escríbenos directamente.',
      privacyNote: 'Al enviar, aceptas que tratemos este mensaje según nuestra {link}.',
    },
    privacy: {
      seoTitle: 'Política de privacidad | Woohop',
      seoDesc: 'Cómo trata Woohop tus datos: sin registro y sin datos personales. Estadísticas anónimas con Google Analytics; las salas de juego se borran tras 3 horas de inactividad.',
      h1: 'Política de privacidad',
      updated: 'Última actualización: 1 de enero de 2027',
      lead: 'Woohop (www.vibeweb100.com) es un sitio gratuito de juegos grupales y rompehielos. Esta página explica con qué datos tratamos, cómo los usamos y qué opciones tienes.',
      sections: [
        ['Por ahora, sin registro', [
          'Hoy no necesitas una cuenta para usar Woohop, y no te pedimos tu nombre, teléfono, dirección ni ningún dato que te identifique. Si en el futuro ofrecemos cuentas, registrarse será opcional, y antes actualizaremos esta página para explicar qué datos recogemos y cómo los usamos.',
        ]],
        ['Lo que escribes en los juegos', [
          'Los juegos de sala que se juegan con varios móviles (como {rooms}) guardan temporalmente en nuestro servidor los apodos y respuestas que introduces, para que los demás de la sala puedan verlos. **Una sala se borra por completo tras 3 horas sin actividad**, y no guardamos ninguna otra copia.',
          'Los juegos con un solo móvil o sin móvil, y las herramientas para juegos de mesa, funcionan en tu dispositivo: nada de lo que escribes se envía a un servidor (salvo «Manda un sonido a tus amigos» en Imita el sonido, que se explica más abajo).',
        ]],
        ['Formulario de contacto', [
          'Lo que envías desde «Contacto», y el email que decidas dejar, llega a nuestro buzón. Solo lo usamos para responderte y mejorar el sitio: nunca para marketing ni lo compartimos con nadie.',
        ]],
        ["Iniciales del regalo: correo y deseos", [
          "En Iniciales del regalo cada uno escribe su deseo antes de la fiesta y todo se revela ese día, así que los datos del evento (apodos, deseos, pistas y quién sacó a quién) se guardan en nuestro servidor **30 días** y luego se borran automáticamente.",
          "Si dejas un correo de forma voluntaria, lo usamos para enviarte la pista del regalo que tienes que comprar, los resultados y el enlace del anfitrión. Los correos se envían a través de Google (Gmail y Apps Script). Tu correo también queda registrado en nuestro servidor y en una hoja de Google Sheets, y se conserva después de borrar el evento; solo quien marque «Recibir también novedades de juegos de Woohop» recibe avisos de juegos nuevos.",
          "Los deseos de todos (el regalo y sus iniciales, **sin apodos ni correos**) se guardan de forma anónima como ideas para otras personas.",
          "Para borrar tu correo, escribe a {mail}.",
        ]],
        ['Imita el sonido: grabaciones y correo', [
          'En el juego normal, las grabaciones se procesan solo en tu dispositivo y no se suben. Solo si usas «Manda un sonido a tus amigos» guardamos en nuestro servidor: el sonido del reto (tu grabación o los 5 segundos que elegiste de un audio o vídeo), su imagen o un fotograma del vídeo, los apodos, los puntos y las imitaciones que aceptes compartir. El vídeo en sí no se sube. Las imágenes se reducen antes en tu dispositivo, lo que también elimina datos como el lugar donde se hicieron.',
          'Mientras un sonido no se haga público, solo quien tenga el enlace puede ver el sonido y su clasificación; no los mostramos en ninguna lista pública. **Todo se borra automáticamente a los 30 días**, y quien creó el sonido puede borrarlo antes. Si algo no está bien, usa «Denunciar este sonido» en la página.',
          'Quien crea un sonido puede añadirlo a los sonidos públicos. Entonces le puede tocar a cualquiera, que verá el sonido, la imagen, los apodos y la clasificación, y podrá oír las imitaciones que los jugadores aceptaron compartir. **Los sonidos públicos no tienen fecha límite y se quedan publicados** hasta que su autor los quita (se borran 30 días después) o los borra. Antes de publicarlo se borran las grabaciones que habían dejado los amigos; solo quedan los apodos y los puntos. Si alguien denuncia un sonido, lo retiramos de los públicos. Para retirar una grabación, desmarca la casilla y vuelve a jugar, o escribe a {mail}.',
          'Si dejas un correo de forma voluntaria, lo usamos para enviarte el audio. Los correos se envían a través de Google (Gmail y Apps Script) con el audio adjunto. Tu correo también queda registrado en nuestra hoja de Google Sheets y se conserva después de borrar el sonido; solo quien marque «Recibir también novedades de juegos de Woohop» recibe avisos de juegos nuevos. Para borrar tu correo, escribe a {mail}.',
        ]],
        ['Almacenamiento del navegador y cookies', [
          'Usamos el almacenamiento local del navegador y una cookie llamada web100_lang para recordar tu idioma, el modo claro u oscuro y los ajustes de los juegos. Se quedan en tu dispositivo y no se usan para seguirte.',
        ]],
        ['Estadísticas de uso (Google Analytics)', [
          'Usamos Google Analytics 4 para entender cómo se usa el sitio: qué páginas se abren, desde qué tipo de dispositivo, desde qué país o región aproximada y qué botones se pulsan en los juegos. Son estadísticas anónimas que nos ayudan a decidir qué mejorar.',
          'Google Analytics instala cookies en tu navegador. Para saber cómo usa Google estos datos, consulta [la explicación de Google](' + GOOGLE_PARTNERS + '). Si no quieres que se te cuente, puedes instalar el [complemento de inhabilitación de Google Analytics](' + GA_OPTOUT + ').',
        ]],
        ['Alojamiento y otros servicios', [
          'El sitio y los servidores de juego los proporciona Cloudflare, y las fuentes se cargan desde Google Fonts. Por seguridad y operación, estos servicios guardan registros de conexión habituales (como la dirección IP y el tipo de navegador); no los usamos para identificarte.',
        ]],
        ['Publicidad', [
          'Woohop es gratis y los anuncios de Google AdSense ayudan a cubrir los gastos del sitio. Aparecen en páginas de lectura, como las reglas de los juegos y las guías, en las páginas de ayudas para noches de juegos y en la pantalla de reglas que se muestra antes de empezar algunos juegos. **Mientras juegas no hay anuncios.**',
          'Los proveedores externos, incluido Google, usan cookies para publicar anuncios según tus visitas anteriores a este sitio web o a otros. Gracias a las cookies de publicidad, Google y sus socios pueden mostrarte anuncios según tus visitas a este sitio y a otros sitios de Internet. En el proceso, estos proveedores pueden recibir tu dirección IP, información sobre tu navegador y dispositivo, y las páginas que has visto.',
          '**Puedes desactivar los anuncios personalizados** en la [configuración de anuncios de Google](' + GOOGLE_ADS_SETTINGS + '), o en [aboutads.info](' + ABOUT_ADS + ') para otros proveedores. Seguirás viendo anuncios, pero no se elegirán según tu navegación.',
          'No compartimos con los anunciantes los apodos, temas ni respuestas que escribes en los juegos, ni el correo electrónico que nos dejes. Si estás en el Espacio Económico Europeo, el Reino Unido o Suiza, te pediremos tu consentimiento para las cookies de publicidad antes de empezar a mostrar anuncios. Podrás cambiar tu elección más adelante en el enlace de configuración de privacidad y cookies, al final de las páginas con anuncios. Más información: [cómo usa Google los datos de los sitios asociados](' + GOOGLE_PARTNERS + ').',
        ]],
        ['Menores', [
          'Grupos de todas las edades pueden usar Woohop, y no recopilamos a sabiendas datos personales de nadie. Si un menor dejó un email u otros datos en el formulario, su madre, padre o tutor puede escribirnos para que los borremos.',
        ]],
        ['Tus derechos y cómo contactarnos', [
          'Para consultar o borrar lo que enviaste por el formulario, o si tienes preguntas sobre esta política, escribe a {mail} o usa nuestro [formulario de contacto]({contact}).',
        ]],
        ['Cambios', [
          'Si esta política cambia, actualizaremos esta página y la fecha de arriba.',
        ]],
      ],
    },
  },

  'zh-CN': {
    seoTitle: '关于我们｜Woohop 免费团建破冰游戏',
    seoDesc: 'Woohop 是免费的在线团建与破冰游戏网站：打开就能玩、无需注册，每个游戏都附玩法和带领说明，支持 8 种语言。',
    h1: '关于 Woohop',
    lead: '让带活动变简单：打开网页就能玩的团建、破冰游戏和桌游小工具。',
    storyTitle: '嗨，我是 Woohop 的创始人',
    story: [
      '我们教会小组会轮流带破冰游戏。轮到的人不一定都擅长：有些长辈不太知道怎么说明规则，有些人站到大家面前，就不知道下一步要做什么。',
      '我就想，如果手机可以帮忙说明规则、出题、计时，那谁都可以带。Woohop 就是这样开始的。',
      '所以这里的游戏打开就能玩，规则也写成可以照着念的话。除了小组，课堂、公司活动、朋友聚会也都适合；另外还有阿瓦隆语音主持、节拍器这类玩桌游用得上的小工具。',
      '我希望主持人可以带得很轻松，不用紧张。更希望玩完之后，大家比原来更了解彼此一点，也多了一些话可以聊。',
      '我的目标是做 100 个游戏。如果你用 Woohop 带过活动，欢迎在下面告诉我，你们玩得怎么样。',
    ],
    contactHeading: '联系我们',
    contactLead: '想推荐游戏、发现哪里出了问题，或者有任何建议，都欢迎告诉我们，每一条都会看。',
    mailLead: '也可以直接给我们发邮件：',
    threadsLead: '新游戏和开发过程都在 Threads：',
    form: {
      type: '想和我们说什么？',
      types: { recommend: '推荐游戏', idea: '改进建议', collab: '合作邀约', other: '其他' },
      game: '和哪个游戏有关？（选填）',
      gameNone: '没有特定的',
      gameSearch: '输入游戏名称查找，例如“炸弹”',
      gameNoMatch: '找不到符合的游戏',
      gameSite: '网站整体',
      message: '内容',
      placeholders: {
        recommend: '游戏叫什么、怎么玩、适合几个人？',
        idea: '哪里出了问题，或者哪里可以更好？如果是问题，请写在哪个页面、发生了什么，用的是手机还是电脑。',
        collab: '简单介绍一下你和想合作的内容',
        other: '想说什么都可以',
      },
      email: '你的邮箱（选填）',
      emailHelp: '想收到回复再填，只会用来回复你。',
      send: '提交',
      sending: '提交中…',
      sentTitle: '收到了，谢谢你！',
      sentDesc: '我们会认真看。如果留了邮箱，需要时会给你回信。',
      again: '再写一条',
      errMessage: '请至少写 5 个字。',
      errEmail: '邮箱格式好像不对。',
      errRate: '提交太频繁了，请过一分钟再试。',
      errServer: '提交失败，请稍后再试，或直接给我们发邮件。',
      privacyNote: '提交即表示你同意我们按照{link}处理这条消息。',
    },
    privacy: {
      seoTitle: '隐私政策｜Woohop',
      seoDesc: 'Woohop 如何处理你的数据：无需注册、不收集个人信息；使用 Google Analytics 匿名统计，房间 3 小时无操作即删除。',
      h1: '隐私政策',
      updated: '最后更新：2027 年 1 月 1 日',
      lead: 'Woohop（www.vibeweb100.com）是免费的团建与破冰游戏网站。本页说明我们会接触到哪些数据、如何使用，以及你可以怎么做。',
      sections: [
        ['目前无需注册', [
          '现在使用 Woohop 不需要账号，我们也不会要求你提供姓名、手机号、地址或任何身份信息。如果将来推出会员功能，注册将是自愿的，而且我们会先更新本页，说明会收集哪些信息、如何使用。',
        ]],
        ['你在游戏中输入的内容', [
          '需要多部手机一起玩的房间类游戏（例如{rooms}）会把你输入的昵称和答案暂存在我们的服务器上，让同一房间的人看到。**房间 3 小时没有任何操作就会整个删除**，我们不会另外保存。',
          '只用一部手机或不用手机的游戏，以及桌游小工具，都在你的设备上运行，输入的内容不会发送到服务器（声音模仿大赛的“出题发给朋友”例外，见下面的说明）。',
        ]],
        ['意见表单', [
          '你通过“联系我们”提交的内容，以及你自愿留下的邮箱，会发送到我们的邮箱。只用于回复你和改进网站，不会用于营销，也不会提供给他人。',
        ]],
        ["拼音猜礼物的 Email 与题目", [
          "拼音猜礼物是活动前先出题、聚会当天揭晓，所以活动数据（昵称、题目、提示、谁抽到谁）会在服务器保留 **30 天**，到期自动删除。",
          "你自愿留下的 Email，用来寄你要准备的题目、最后的结果，以及主办专用网址。邮件由 Google（Gmail 与 Apps Script）发出，Email 会另外记在我们的服务器和 Google 表格，活动删除后也会保留；只有勾选“也愿意收到 Woohop 新游戏的消息”的人，才会收到新游戏的通知。",
          "大家出的题目（想要的礼物和拼音首字母，**不含昵称与 Email**）会匿名留下来，当作其他人想题目时的参考。",
          "想删除你的 Email，请写信到 {mail}。",
        ]],
        ['声音模仿大赛的录音与 Email', [
          '一般玩法的录音只在你的设备上处理，不会上传。只有使用“出题发给朋友”时，会把下面这些存在我们的服务器：你出的题目（录音，或你从音频、视频选的那 5 秒声音）、你放的题目图片或视频里的一张画面、昵称、分数，以及你同意让大家听的模仿录音。视频本身不会上传，图片上传前会先在你的设备缩小，并去掉拍摄地点等信息。',
          '没有放进大家的题库的题目，有链接的人才看得到题目和排行榜，我们不会公开列出。**30 天后整题自动删除**，出题的人也可以自己提前删掉。题目有问题可以点页面上的“举报这一题”。',
          '出题的人可以自己选择把题目“放进题库”。这时任何人都可能随机玩到这一题，看到题目的声音、图片、昵称和排行榜，也听得到挑战者同意公开的模仿录音。**公开的题目不设期限，会一直保留**，直到出题的人拿出来（再保留 30 天后删除）或删掉。公开之前朋友留下的录音会先删除，只留昵称和分数。题目被举报就会下架。挑战者想收回录音，可以取消勾选后再玩一次，或发邮件到 {mail}。',
          '你自愿留下的 Email，用来把音频寄给你自己。邮件由 Google（Gmail 与 Apps Script）发出，音频会附在邮件里；Email 会另外记在我们的 Google 表格，题目删除后也会保留。只有勾选“也愿意收到 Woohop 新游戏的消息”的人，才会收到新游戏的通知。想删除你的 Email，请写信到 {mail}。',
        ]],
        ['浏览器存储与 Cookie', [
          '我们使用浏览器的本地存储（localStorage）和一个名为 web100_lang 的 Cookie，记住你选择的语言、深浅模式和游戏设置。这些只保存在你的设备上，不会用来追踪你。',
        ]],
        ['使用统计（Google Analytics）', [
          '我们使用 Google Analytics 4 了解网站的使用情况，例如打开了哪些页面、使用什么设备、大约来自哪个国家或地区，以及在游戏中点了哪些按钮。这些是匿名的统计数据，用来决定改进哪些游戏。',
          'Google Analytics 会在你的浏览器中设置 Cookie。想了解 Google 如何处理这些数据，请看[Google 的说明](' + GOOGLE_PARTNERS + ')；不想被统计，可以安装 [Google Analytics 停用插件](' + GA_OPTOUT + ')。',
        ]],
        ['托管与其他服务', [
          '网站和游戏服务器由 Cloudflare 提供，字体来自 Google Fonts。这些服务出于安全和运维需要，会留下一般的访问日志（例如 IP 地址、浏览器类型），我们不会用这些数据识别你的身份。',
        ]],
        ['广告', [
          'Woohop 免费给大家玩，我们用 Google AdSense 的广告来支付网站的开销。广告放在玩法说明、攻略这类阅读页面、桌游助手的工具页，以及部分游戏开始前的规则说明画面，**游戏进行中不会出现广告**。',
          '包括 Google 在内的第三方广告商会使用 Cookie，根据你之前访问本网站或其他网站的记录投放广告。Google 使用广告 Cookie，让它和合作伙伴可以根据你访问本网站和其他网站的情况，向你展示广告。在此过程中，这些广告商可能会获取你的 IP 地址、浏览器与设备信息，以及你浏览过的页面。',
          '**你可以关闭个性化广告**：到 [Google 广告设置](' + GOOGLE_ADS_SETTINGS + ')调整，或到 [aboutads.info](' + ABOUT_ADS + ') 停用其他广告商的个性化广告。关闭之后还是会看到广告，只是不会根据你的浏览记录挑选。',
          '你在游戏里输入的昵称、题目和答案，以及你留给我们的邮箱，我们都不会提供给广告商。如果你在欧洲经济区、英国或瑞士，广告开始显示前会先询问你是否同意使用广告 Cookie；之后想改变选择，可以点有广告的页面最下方的隐私权和 Cookie 设置。想了解更多，请看 [Google 如何使用合作网站的数据](' + GOOGLE_PARTNERS + ')。',
        ]],
        ['儿童', [
          '各年龄段的团体都可以使用 Woohop，我们不会有意收集任何人的个人信息。如果孩子通过表单留下了邮箱或其他信息，家长可以发邮件请我们删除。',
        ]],
        ['你的权利与联系方式', [
          '想查询或删除你通过表单提供的信息，或对本政策有任何疑问，请发邮件到 {mail}，或使用[联系表单]({contact})。',
        ]],
        ['政策更新', [
          '本政策如有变更，会更新本页和上方的日期。',
        ]],
      ],
    },
  },
};
