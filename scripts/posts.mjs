function chart(title, rows) {
  const colors = ["#344b8c", "#007b70"];
  const height = 108 + rows.length * 94;
  const label = rows.map(([name,n,a,b]) => name + " — full call " + a + " of " + n + ", correct side " + b + " of " + n).join(". ");
  return `<figure><svg role="img" aria-label="${title}. ${label}" viewBox="0 0 560 ${height}" width="100%" style="display:block;height:auto" font-family="Arial,sans-serif" font-size="20" fill="#1b273c">
  <rect width="560" height="${height}" fill="#f5f6fa" rx="14"/>
  <text x="22" y="38" font-size="26" font-weight="bold">${title}</text>
  <rect x="23" y="61" width="18" height="14" rx="3" fill="${colors[0]}"/><text x="50" y="76">Full call correct</text>
  <rect x="232" y="61" width="18" height="14" rx="3" fill="${colors[1]}"/><text x="259" y="76">Correct side</text>
  ${rows.map(([name,n,a,b],i) => `<g transform="translate(0 ${94+i*94})">
  <path d="M22 0H538" stroke="#d7dce6"/>
  <text x="22" y="40" font-weight="bold">${name}</text><text x="22" y="65" font-size="18" fill="#566177">${n} clips</text>
  ${[a,b].map((v,j)=>`<g transform="translate(148 ${19+33*j})">
  <rect width="303" height="21" rx="3" fill="#e1e5ef"/><rect width="${303*v/n}" height="21" rx="3" fill="${colors[j]}"/>
  <text x="390" y="18" text-anchor="end" font-weight="bold" fill="${colors[j]}">${(100*v/n).toFixed(1)}%</text></g>`).join("")}</g>`).join("")}
  </svg></figure>`;
}

export const posts = [{
  id: 20261211,
  slug: "gpt-6-3-can-kinda-referee-foil-fencing",
  date: "2026-12-11T23:45:00Z",
  categories: [3],
  replacements: [],
  title: { rendered: "GPT-6.3 Can (Kinda) Referee Foil Fencing" },
  excerpt: { rendered: "I had GPT-6.3 Astra take a foil refereeing test 20 times. How often did it get the call right? And how often did it get the right fencer for the wrong reason?" },
  content: { rendered: `
<p>Yesterday, GPT-6.3 Astra came out, and I saw some pretty insane videos online of what people were doing with it. I quickly convinced myself that it really was that good by having it redo the graphics for my <a href="https://rivka.me/updraft/">fitness game</a> (I’ll probably write a separate post about that soon) and <a href="https://x.com/rivkalipko/status/2131530829511762120">make a cool visualization of my brain scan</a>.</p>

<p>One thing I found particularly interesting was how much better GPT-6.3 had gotten at working with video and audio. People were having it sync videos to music and even <a href="https://x.com/0xfflock/status/2131480775543644203">display the notes underneath a musical performance</a>.</p>

<p>So naturally, I wanted to see if it could referee fencing.</p>

<p>I had it use my browser to take the <a href="https://refereetest.quarte-riposte.com/">Quarte Riposte referee test</a> by <a href="https://www.reddit.com/user/venuswasaflytrap/">u/venuswasaflytrap</a> 20 times, for a total of 120 calls. A few videos came up more than once, so I kept only its first attempt at each one. That left me with 109 calls.</p>

<p>It did a lot better than I expected!</p>

${chart("How often did GPT-6.3 get it right?", [["Overall",109,83,100],["One light",80,63,79],["Two lights",29,20,21]])}

<p>It got 83 of the 109 calls completely right (76.1%). On another 17, it picked the right fencer but got the action wrong. So if all you care about is whether it picked the right side, it got 100 of 109 right (91.7%).</p>

<p>Now, you might be thinking that a lot of these are one-light calls, so of course it got the side right. And you’d be right. It only missed one of those. But even when both fencers got a light, it still picked the right side 21 out of 29 times (72.4%), which is better than you’d expect from flipping a coin.</p>

${chart("What about the harder calls?", [["Easy",72,68,70],["Medium",19,13,18],["Difficult",18,2,12]])}

<p>Unsurprisingly, it did really well on the easy calls, getting the full call right 94.4% of the time and the side right 97.2% of the time. Even on the medium calls, it only got the side wrong once.</p>

<p>On the difficult calls, though, it got the full call right just 2 out of 18 times. It still picked the right side 12 times (66.7%), but with only 18 calls, that’s not statistically distinguishable from guessing.</p>

<p>I think it’s interesting that, at least in fencing, the things humans find hard seem to be the things AI finds hard too. In a lot of other domains, AI is really good at things humans are bad at and really bad at things humans are good at.</p>

<p>I went back and watched a few of the videos it got wrong, and for some of them I honestly have no clue how it screwed up. But one pattern I noticed was that it often struggled when I was relying on sound to tell two actions apart.</p>

<p>I actually noticed this partway through the test and asked it if it could hear the audio on the website. It said no. So I uploaded one of those videos directly to GPT-6.3, audio and all. It still got the call wrong. I’d be curious to see how much better it would do with audio on the whole test. My guess is that we humans still have an edge when it comes to picking out the sound of blade contact over all the other noise in a fencing venue.</p>

<p>Anyway, it’s pretty cool that AI has gotten to the point where it can (kinda) referee foil fencing. I’m also happy to be posting again (it’s been such a long time)! If you want to poke around, you can find the <a href="https://docs.google.com/spreadsheets/d/1VzYjT-YG8xRkD_7yjU_AlUwQm4r5GlN6eL0H1nbF42g/edit?usp=sharing">raw data here</a>.</p>` }
}];
