// "How to host office party bingo" — English version (2026-12-20, rewritten from zh-TW, not translated line by line). Structure: see src/guides.mjs.
// Game name and buttons follow the English game page (Bingo Brawl, VIP ball, Classic, Copy link). Timings come from timeHint in apps/yearend/app/app.js.
export default {
  "min": 7,
  "og": ["How to host party bingo", "Prizes, timing and an MC script"],
  "title": "How to host bingo at an office party: prizes, timing and a ready-made script",
  "desc": "How many prizes to set, how many lines to play, when to start and what to say on stage. Everything you need to turn the prize draw into bingo.",
  "h1": "How to host bingo at an office party: prizes, timing and a ready-made script",
  "seoTitle": "How to Host Office Party Bingo: Prizes, Timing & MC Script | Woohop",
  "seoDesc": "Running prize bingo at the office holiday party? How many prizes to set, how long 1, 2 or 3 lines take, when to play, what to say as the MC, what to test first, and what to do about latecomers, dead phones and crowds over 40.",
  "lead": [
    "The risky part of any office party is the prize draw: one name after another gets called, and everyone else just claps. Make it bingo instead and the whole room is watching their own card from the first ball. Until the last prize is gone, anyone can still win.",
    "This guide is for whoever ends up holding the microphone. Using Woohop’s [Bingo Brawl](game:yearend-bingo) as the example, it covers how to set the prizes, when to play, what to say at each stage, and what to do when something goes wrong."
  ],
  "blocks": [
    { "cta": "yearend-bingo" },

    { "h2": "The game in 30 seconds" },
    { "p": "The host opens a room on a laptop connected to the projector. Everyone scans the QR code, and each phone becomes a 5×5 bingo card. When a number comes up on the big screen, players tap it on their own card to stamp it. Complete enough lines and you’ve got bingo. **The earlier your bingo, the bigger your prize.**" },
    { "p": "Every 5 balls there’s a mini-game, and the winners stamp any square they like. Special balls also drop without warning: one might give everybody a free square, another might blow a square off anyone who’s about to win. You don’t need to memorise any of it, because the big screen explains the rules as you go." },
    { "figs": [["p01-card", "A bingo card on a phone: the number just drawn is glowing, with a prompt to tap it"], ["p02-mini", "A mini-game on a phone: count to 10 in your head and press stop"]], "caption": "Left: your number came up, so tap to stamp it. Right: one of the mini-games that appear every 5 balls." },

    { "h2": "Before the party: setting the prizes" },
    { "p": "When you open the room, list the prizes from biggest to smallest, with **the grand prize at the top**. Each level can have several prizes, and you can have up to 8 levels. The first bingo wins the grand prize, the next ones work their way down the list, and nobody wins twice." },
    {
      "ul": [
        "**The number of prizes sets the length of the game**: it ends when the last one is won. For your first time, 6 to 10 prizes is about right.",
        "**One big prize, several small ones**: for example 1 grand prize, 2 second prizes and 3 third prizes. Plenty of small prizes keeps people playing after the big one is gone.",
        "**Hand out “something for everyone” gifts separately**: if they’re on the prize list, the game won’t end until almost the whole room has bingo.",
        "**Name the actual prize**: the names go up on the big screen, so write what it is. That’s a lot more tempting than “3rd prize”. You have up to 16 characters."
      ]
    },
    { "figs": [["02-prizes", "The big screen shows today’s prizes: one grand prize, two second prizes and three third prizes"]], "caption": "The game opens by showing the prizes, which is your moment to talk them up." },

    { "h2": "One, two or three lines? Check your schedule" },
    { "p": "There are two more choices when you open the room: how many lines make a bingo, and whether to play with special balls and mini-games. With 30 people and 6 prizes, expect roughly this:" },
    {
      "ul": [
        "**1 line**: about 16 minutes with special balls, 12 in Classic. Good when time is tight or you want to play two rounds.",
        "**2 lines**: about 24 minutes with special balls, 15 in Classic. **Pick this for your first time.**",
        "**3 lines**: about 29 minutes with special balls, 17 in Classic. Best when bingo is the main event."
      ]
    },
    { "p": "“With special balls” includes the mini-games too and gets the room much louder, so choose it if you have the time. “Classic” is numbers only, which suits a quieter crowd or a tight programme. Whenever you change the prizes, the setup screen updates its time estimate, so you can put that number straight into your running order." },

    { "h2": "When to play" },
    {
      "ul": [
        "**Open the room while people are arriving**: put the QR code on the big screen and let everyone scan it as they sit down. The room only closes after 3 hours without any activity.",
        "**Start after the main course, before dessert**: people have eaten, and nobody has started heading home yet.",
        "**Avoid the moment food is served**: with plates going round and hands full, nobody will be playing the mini-games.",
        "**Get the speeches done first**, and warn the boss: when the VIP ball comes up, you’ll want them on stage."
      ]
    },
    { "figs": [["01-lobby", "The lobby on the big screen: room code and QR code on the left, 15 players who have joined on the right"]], "caption": "Show this screen while guests arrive, and you can see at a glance who’s in." },

    { "h2": "Ten-minute check before you start" },
    {
      "ul": [
        "**Screen**: connect to the projector or TV, then walk to the back table. If you can’t read the numbers from there, neither can they.",
        "**Sound**: plug the laptop into the venue speakers. The music switch is at the top right of the screen.",
        "**Internet**: the laptop and all the phones need a connection, but they don’t have to be on the same Wi-Fi. If the venue’s signal is weak, try running the laptop from your phone’s hotspot.",
        "**Player limit**: it’s set to 30 by default. You can raise it to 40 when you open the room.",
        "**A helper on the floor**: ask someone to help people who get stuck with the QR code, so you can keep talking."
      ]
    },

    { "h2": "What to say: a script you can read out" },
    { "h3": "Opening" },
    { "p": "“**No names out of a hat this year. We’re playing bingo! Grab your phone and scan the QR code on the big screen. Everyone gets their own card, and the sooner you get bingo, the bigger your prize!**”" },
    { "h3": "Before the first ball" },
    { "p": "“**When your number comes up, you have to tap it yourself. If you forget, it doesn’t count! Get two lines and hit Bingo. Every five balls there’s a mini-game, and the winners pick a free square.**” Change the number of lines to match your settings." },
    { "h3": "When someone is one away" },
    { "p": "When someone needs just one more square, their name takes over the whole big screen for a few seconds. “**Jake and Leo are one away! If you’re sitting next to them, tell us: which number do they need?**” Reading out names is the simplest way to warm up a room, and it works every time." },
    { "figs": [["03-board", "“One away!” fills the big screen with Jake’s and Leo’s names and avatars"]], "caption": "As soon as the names pop up, read them out." },
    { "h3": "When the VIP ball comes up" },
    { "p": "“**It’s the VIP ball! The machine doesn’t choose this one, the boss does. Come on up! And everyone else, shout out the number you need!**” Let the room shout for a few seconds before they tap. It’s usually the loudest moment of the night." },
    { "figs": [["05-boss", "The VIP ball on the big screen, with all the remaining numbers to choose from"]], "caption": "The game waits while your guest taps a number directly on the laptop. Nobody to call up? The button at the bottom right draws one at random." },
    { "h3": "When someone gets bingo" },
    { "p": "“**We have our first bingo! What did they win? I’m not telling you yet. Everyone else, keep going, there are more prizes to come!**”" },
    { "figs": [["06-bingo", "“Bingo!” fills the big screen with the winner’s name"]], "caption": "The big screen celebrates the winner. What they’ve won stays secret until the end." },
    { "h3": "Prize-giving" },
    { "p": "Once every prize has a winner, a curtain closes and the awards begin. Winners are revealed one by one on their own, from the smallest prize up to the grand prize, so there’s nothing to press. When the grand prize is out, call all the winners up together for their prizes and a photo. “**And finally, this year’s grand prize goes to…**” Save that line for when only the grand prize is left." },
    { "figs": [["07-result", "The podium: the grand prize winner in the middle, second prize winners on either side, third prize winners in a row below"]], "caption": "It ends on the podium, which makes a good backdrop for the group photo." },

    { "h2": "Tips for running it smoothly" },
    {
      "ul": [
        "**The game moves along by itself**: once you press start, the rules, the prizes, the cards and the balls all follow automatically, with 5 seconds between balls. When someone gets bingo, it shows who won for a few seconds and then carries on. Need more time? Press Pause at the bottom right. To go faster, press the space bar or the button next to Pause.",
        "**No need to explain the mini-games**: a short animation on the big screen shows how each one works before it starts. You just cheer people on.",
        "**No arguments over a tie**: if several people get bingo on the same ball and it affects who wins what, a mini-game decides it on the spot."
      ]
    },

    { "h2": "FAQ" },
    {
      "faq": [
        ["What if there are more than 40 of us?", "A room holds up to 40 players, not counting the host. For a bigger party, give each table one card, have the whole table watch the numbers, and let them share the prize. If you have a 40+ event and want everyone in one game, write to woohop@vibeweb100.com with your headcount and venue."],
        ["Can latecomers still join?", "Yes, but the QR code isn’t shown once the game has started. Before you begin, press “Copy link” in the lobby and post it in your company chat. Anyone who opens the link gets a card, and can still stamp numbers that were drawn earlier."],
        ["What if a phone dies or someone closes the page?", "If they reopen it in the same browser on the same phone, their card and stamps are still there. On a different phone they’ll need to join again and will get a new card."],
        ["Can we play without a projector?", "You need one screen everyone can see, but a large TV works just as well. With a small group, a laptop in the middle of the table is enough."],
        ["Does this work with paper bingo cards too?", "The advice on prizes, timing and what to say all applies. You’ll just need to print the cards, check each winner’s numbers by hand, and come up with your own mini-games."],
        ["Is it free? Do we need an app?", "Bingo Brawl is a free web game. There’s nothing to download, and neither the host nor the players need to sign up."]
      ]
    },
    { "guide": "yearend-party-games" }
  ]
};
