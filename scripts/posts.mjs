// First attempt per clip in referee_calls_120, grouped by site_difficulty
// and observed_light_count. Each triple is [clips, full call correct, correct side].
const calls = [
  { difficulty: "Easy", one: [58, 56, 58], two: [14, 12, 12] },
  { difficulty: "Medium", one: [10, 6, 10], two: [9, 7, 8] },
  { difficulty: "Difficult", one: [12, 1, 11], two: [6, 1, 1] }
];

function total(...rows) {
  return rows.reduce((a, b) => a.map((value, i) => value + b[i]));
}

function chart(groupBy) {
  const byLights = groupBy === "lights";
  const title = byLights ? "How often did <span style='white-space:nowrap'>GPT-6.3</span> get it right?" : "What about the harder calls?";
  const lights = ["One light", "Two lights"];
  const levels = calls.map(row => row.difficulty);
  const labels = byLights ? ["Overall", ...lights] : levels;
  const filters = byLights ? ["All", ...levels] : ["All", ...lights];
  const subsets = byLights
    ? [calls, ...calls.map(row => [row])].map(rows => {
        const one = total(...rows.map(row => row.one));
        const two = total(...rows.map(row => row.two));
        return [total(one, two), one, two];
      })
    : [calls.map(row => total(row.one, row.two)), calls.map(row => row.one), calls.map(row => row.two)];
  const buttons = (name, options) => `<div class="call-options" role="group" aria-label="${name}">${options.map((text, i) =>
    `<button type="button" aria-pressed="${i === 0}">${text}</button>`).join("")}</div>`;
  return `<figure class="call-chart" aria-labelledby="calls-${groupBy}" data-subsets="${JSON.stringify(subsets)}">
    <h3 id="calls-${groupBy}">${title}</h3>
    <div class="call-controls" hidden>
      ${buttons(byLights ? "Filter by difficulty" : "Filter by number of lights", filters)}
      ${buttons("Show results as", ["Percent", "Count"])}
    </div>
    <div class="call-key" aria-hidden="true"><span>Full call correct</span><span>Correct side</span></div>
    <div aria-live="polite" aria-atomic="true">${subsets[0].map(([n, full, side], i) => `
      <div class="call-row">
        <div class="call-label"><strong>${labels[i]}</strong><span>${n} clips</span></div>
        ${[full, side].map((v, j) => `<div class="call-bar" role="img" aria-label="${j ? "Correct side" : "Full call correct"}: ${v} of ${n}">
          <div><i style="width:${100*v/n}%"></i></div><b>${(100*v/n).toFixed(1)}%</b>
        </div>`).join("")}
      </div>`).join("")}</div>
  </figure>`;
}

export const posts = [{
  id: 20261211,
  slug: "gpt-6-3-can-kinda-referee-foil-fencing",
  date: "2026-12-11T23:45:00Z",
  categories: [3],
  _embedded: { "wp:featuredmedia": [{ source_url: "https://rivka.me/wp-content/uploads/2026/12/foil-referee.png" }] },
  replacements: [],
  title: { rendered: "GPT-6.3 Can (Kinda) Referee Foil Fencing" },
  excerpt: { rendered: "I had GPT-6.3 Astra take a foil refereeing test 20 times. How often did it get the call right? And how often did it get the right fencer for the wrong reason?" },
  content: { rendered: `
<p>Yesterday, GPT-6.3 Astra came out, and I saw some pretty insane videos online of the things you could do with it. I was able to quickly confirm that it really was an amazing model by revamping the graphics for my <a href="https://rivka.me/updraft/">fitness game</a> (I’ll probably write a separate post about it soon) and <a href="https://x.com/rivkalipko/status/2131530829511762120">making a cool visualization of my brain scan</a>.</p>

<p>One thing I thought was particularly interesting was that GPT-6.3 was a huge upgrade in both video and audio processing. For example, people were able to have it synchronize videos to music or <a href="https://x.com/0xfflock/status/2131480775543644203">overlay notes underneath a musical performance</a>. So I was curious if maybe it could referee fencing.</p>

<p>I had it use my browser to take the <a href="https://refereetest.quarte-riposte.com/">Quarte Riposte referee test</a> by <a href="https://www.reddit.com/user/venuswasaflytrap/">u/venuswasaflytrap</a> 20 times, for a total of 120 calls. Some videos appeared more than once in the sample, so I kept only the first attempt at each video and ended up with 109 calls. Overall, it did a lot better than I expected!</p>

${chart("lights")}

<p>It got 83/109 calls right, for an overall accuracy of 76.1%. And if we only consider whether it gave the point to the correct side, even if it made the wrong call, it had 91.7% accuracy. You might think that it only did well because a lot of the calls were one-light calls and therefore pretty easy. But it actually still did better than chance even when I restricted the sample to touches where both fencers got a light on. It gave the point to the correct side 21 out of 29 times (72.4%).</p>

${chart("difficulty")}

<p>It unsurprisingly did very well on the easy calls, getting 94.4% of the full calls correct and the correct side 97.2% of the time. It also did pretty well at getting the correct side on the medium calls (18 out of 19). But on the hard calls, it did substantially worse, getting the full call wrong 16 out of 18 times. It got the correct side 66.7% of the time, which, with only 18 calls, isn’t statistically distinguishable from chance (50%).</p>

<p>Since these difficulty ratings are assigned by humans, this suggests that AI struggles with a lot of the same things humans do. I think this is interesting because in a lot of other domains, AI is really good at things humans are bad at, yet really bad at things humans are good at.</p>

<p>I manually watched a few of the videos it got wrong, and for some of them I honestly have no clue how it screwed up. But one pattern I noticed was that it often got the call wrong when audio was important for distinguishing between two actions. I actually noticed this partway through the test and asked it whether it could hear the audio from the website, and it said no. However, even when I uploaded one of the videos directly to GPT-6.3 (so it could hear the audio), it still got it wrong. So I think we humans still have an advantage when it comes to distinguishing the sound of blade contact from all the ambient noise.</p>

<p>Anyway, it’s interesting to see that AI has advanced so much that it can (kinda) referee foil fencing. I’m also happy to be posting again (it’s been such a long time)! If you’re interested in exploring more, you can see the <a href="https://docs.google.com/spreadsheets/d/1VzYjT-YG8xRkD_7yjU_AlUwQm4r5GlN6eL0H1nbF42g/edit?usp=sharing">raw data here</a>.</p>` }
}];
