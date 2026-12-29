// Asks GitHub for the numbers of one account and draws them: the garden, the cards and the visitors' meadow, by day and by night, plus the latest repositories in the README.
// .github/workflows/update.yml runs it every day. By hand: GITHUB_TOKEN=$(gh auth token) node tracker/update.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { join, resolve } from 'node:path';
const USER = 'jamaal-Abdirahem', root = resolve(import.meta.dirname, '..'), art = (f, type = 'image/webp') => `data:${type};base64,${readFileSync(join(import.meta.dirname, 'art', f)).toString('base64')}`;

/* ---------- the numbers: public repositories only, so no private name can appear ---------- */
const ask = async (query, variables) => {
  const answer = await fetch('https://api.github.com/graphql', { method: 'POST', headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-tracker' }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(30000) });
  const said = await answer.json(); if (!answer.ok || said.errors || !said.data?.user) throw new Error(`GitHub did not send the numbers: ${answer.status} ${JSON.stringify(said.errors || said.message)}`); return said.data.user;
};
const query = `query($user:String!,$after:String){user(login:$user){createdAt followers{totalCount} contributionsCollection{contributionYears contributionCalendar{totalContributions weeks{contributionDays{date weekday contributionCount contributionLevel}}}}
repositories(first:100,after:$after,ownerAffiliations:OWNER,privacy:PUBLIC,isFork:false,orderBy:{field:PUSHED_AT,direction:DESC}){totalCount pageInfo{hasNextPage endCursor} nodes{name url pushedAt primaryLanguage{name}}}}}`;
let user, after = null; const repos = [];
do {
  user = await ask(query, { user: USER, after }); repos.push(...user.repositories.nodes); after = user.repositories.pageInfo.hasNextPage ? user.repositories.pageInfo.endCursor : null;
} while (after);
const { weeks, totalContributions: total } = user.contributionsCollection.contributionCalendar, days = weeks.flatMap((w) => w.contributionDays);
let run = 0, streak = 0; for (const d of days) { run = d.contributionCount ? run + 1 : 0; streak = Math.max(streak, run); }
const active = days.filter((d) => d.contributionCount).length, count = {}; for (const { name, primaryLanguage: l } of repos) if (l && name !== USER) count[l.name] = (count[l.name] || 0) + 1;
const known = Object.values(count).reduce((a, b) => a + b, 0), languages = Object.entries(count).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5).map(([name, n]) => ({ name, n, share: n / known }));
const allYears = [...user.contributionsCollection.contributionYears].sort(), each = await ask(`query($user:String!){user(login:$user){${allYears.map((y) => `y${y}:contributionsCollection(from:"${y}-01-01T00:00:00Z",to:"${y}-12-31T23:59:59Z"){contributionCalendar{totalContributions}}`).join(' ')}}}`, { user: USER });
const years = allYears.map((y) => ({ y, n: each[`y${y}`].contributionCalendar.totalContributions })), allTime = years.reduce((a, b) => a + b.n, 0);
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], week = DAYS.map((name, i) => ({ name, n: days.filter((d) => d.weekday === i).reduce((a, d) => a + d.contributionCount, 0) }));
const months = {}; for (const d of days) months[d.date.slice(0, 7)] = (months[d.date.slice(0, 7)] || 0) + d.contributionCount; const [bestMonth] = Object.entries(months).sort((a, b) => b[1] - a[1])[0], bestDay = Math.max(...days.map((d) => d.contributionCount));

/* ---------- the visitors: everybody who opened an issue "Plant a flower: colour" gets one flower ---------- */
const COLOURS = { white: 1, yellow: 2, orange: 3, red: 4 }, book = join(import.meta.dirname, 'visitors.json'), visitors = JSON.parse(readFileSync(book, 'utf8')), done = [];
const issues = await fetch(`https://api.github.com/repos/${USER}/${USER}/issues?state=open&sort=created&direction=asc&per_page=100`, { headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'User-Agent': 'profile-tracker' }, signal: AbortSignal.timeout(30000) });
if (!issues.ok) throw new Error(`GitHub did not send the visitors: ${issues.status}`);
for (const { number, title, user: who, pull_request: pull } of await issues.json()) {
  // only the colour and the account name are used, never the words a visitor wrote
  const colour = /^plant a flower: (white|yellow|orange|red)$/i.exec(title.trim())?.[1].toLowerCase(); if (!colour || pull || !/^[a-z0-9-]{1,39}$/i.test(who?.login || '')) continue;
  const at = visitors.findIndex((v) => v.name === who.login); if (at >= 0) visitors.splice(at, 1); visitors.push({ name: who.login, colour }); done.push(number);
}
writeFileSync(book, `[\n${visitors.map((v) => `  ${JSON.stringify(v)}`).join(',\n')}\n]\n`.replace('[\n\n]', '[]')); if (process.env.PLANTED) writeFileSync(process.env.PLANTED, done.join('\n'));

/* ---------- drawing ---------- */
const W = 1280, safe = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), plural = (n, one, many) => (n === 1 ? one : many);
const fonts = `@font-face{font-family:T;src:url(${art('title.woff', 'font/woff')})}@font-face{font-family:F;src:url(${art('text.woff', 'font/woff')})}.t{font-family:T,Impact,sans-serif}.f{font-family:F,Arial,sans-serif}text{text-anchor:middle}`;
const svg = (h, label, style, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" role="img" aria-label="${safe(label)}"><style>${fonts}${style}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style><defs><clipPath id="r"><rect width="${W}" height="${h}" rx="30"/></clipPath></defs><g clip-path="url(#r)">${body}</g></svg>\n`;
const STAR = 'M0-10C1.500-3 3-1.500 10 0 3 1.500 1.500 3 0 10-1.500 3-3 1.500-10 0-3-1.500-1.500-3 0-10Z';

/* the garden: one flower for each day with contributions */
const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 }, PETALS = ['', '#ffffff', '#f5c723', '#ff9a3d', '#ff5a5f'], SIZE = [0, 8, 9.5, 10.5, 11.5];
const flower = (l) => { const s = SIZE[l], p = Array.from({ length: 5 }, (_, i) => { const a = (i / 5) * Math.PI * 2 - Math.PI / 2; return `<circle cx="${(Math.cos(a) * s * 0.52).toFixed(2)}" cy="${(Math.sin(a) * s * 0.52).toFixed(2)}" r="${(s * 0.46).toFixed(2)}"/>`; }).join(''); return `<g id="f${l}"><g fill="${PETALS[l]}">${p}</g><circle r="${(s * 0.32).toFixed(2)}" fill="${l === 2 ? '#e8641b' : '#ffd84d'}"/></g>`; };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const stars = Array.from({ length: 95 }, () => [(rnd() * W) | 0, (rnd() * 330) | 0]).filter(([x, y]) => x < 250 || x > 1025 || y < 40 || y > 235).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${(0.8 + rnd() * 1.4).toFixed(1)}" fill="#fff" opacity="${(0.35 + rnd() * 0.6).toFixed(2)}"/>`).join('');
function garden(night) {
  const step = 22, left = (W - weeks.length * step) / 2 + step / 2, topY = 586, when = night ? 'night' : 'day'; let month = '', lastX = -99;
  const beds = weeks.map(({ contributionDays: w }, i) => {
    const x = left + i * step, m = new Date(`${w[0].date}T00:00Z`).toLocaleString('en', { month: 'short', timeZone: 'UTC' }); let name = '';
    if (m !== month) { if (i < weeks.length - 1 && x - lastX > 60 && !(i === 0 && w[0].date.slice(8) > '14')) { name = `<text class="f" x="${x}" y="${topY - 20}" font-size="20" fill="#fff" opacity=".8">${m}</text>`; lastX = x; } month = m; }
    return name + w.map((d) => { const l = LEVEL[d.contributionLevel] ?? 0, y = topY + d.weekday * step; return l ? `<use href="#f${l}" x="${x}" y="${y}"/>` : `<circle cx="${x}" cy="${y}" r="2.400" fill="#b9e08a" opacity=".38"/>`; }).join('');
  }).join('');
  const twinkle = [[150, 90, 1.5], [232, 40, 0.9], [1034, 44, 1.1], [985, 235, 0.8], [240, 250, 0.8]].map(([x, y, s], i) => `<g transform="translate(${x} ${y}) scale(${s})"><path class="tw" style="animation-delay:-${i * 0.9}s" d="${STAR}" fill="#f5c723"/></g>`).join('');
  const sky = night ? `${stars}<circle cx="1140" cy="118" r="150" fill="url(#glow)"/><image href="${art('moon.webp')}" x="1085" y="63" width="110" height="110"/>${twinkle}` : `<circle cx="1140" cy="118" r="200" fill="url(#glow)"/><circle cx="1140" cy="118" r="54" fill="#fff6cf"/><image class="c1" href="${art('cloud-1.webp')}" x="34" y="46" width="180" height="90"/><image class="c2" href="${art('cloud-2.webp')}" x="330" y="262" width="170" height="85"/>`;
  return svg(752, `Jamal Abdirahim, full-stack developer in Mogadishu. A garden with one flower for each day I worked on GitHub: ${active} flowers in the last 12 months. Orgi the goat walks above it.`,
    `.walk{animation:walk 17s linear -8s infinite}.legs{animation:legs .95s steps(12) infinite}.c1,.c2{animation:drift 26s ease-in-out infinite alternate}.c2{animation-direction:alternate-reverse}.tw{animation:tw 4s ease-in-out infinite}@keyframes walk{from{transform:translateX(-880px)}to{transform:translateX(660px)}}@keyframes legs{to{transform:translateX(-4560px)}}@keyframes drift{from{transform:translateX(-30px)}to{transform:translateX(70px)}}@keyframes tw{50%{transform:scale(.45) rotate(45deg);opacity:.5}}`,
    `<defs><linearGradient id="sky" x2="0" y2="1">${night ? '<stop stop-color="#0b1438"/><stop offset=".6" stop-color="#2c2f7c"/>' : '<stop stop-color="#1f7cf0"/><stop offset=".55" stop-color="#a9d8fb"/>'}</linearGradient><radialGradient id="glow"><stop stop-color="#fff3b8" stop-opacity="${night ? 0.45 : 0.9}"/><stop offset="1" stop-color="#fff3b8" stop-opacity="0"/></radialGradient>${[1, 2, 3, 4].map(flower).join('')}</defs>
<rect width="${W}" height="752" fill="url(#sky)"/>${sky}<image href="${art(`meadow-${when}.webp`)}" x="-160" y="130" width="1600" height="660"/>
<text class="t" x="640" y="146" font-size="118" fill="#fff">Jamal Abdirahim</text><text class="f" x="640" y="214" font-size="38" fill="#fff">Full-stack developer in Mogadishu</text>
<g class="walk"><g transform="translate(870 262)"><ellipse cx="-122" cy="211" rx="74" ry="9" fill="#0a2a12" opacity=".35"/><g transform="scale(-1 1)"><svg width="228" height="240" viewBox="0 0 380 400"><image class="legs" href="${art(`orgi-${when}.webp`)}" width="4560" height="400"/></svg></g></g></g>
<rect x="28" y="490" width="${W - 56}" height="238" rx="22" fill="${night ? '#07142b' : '#12400f'}" opacity="${night ? 0.72 : 0.78}"/>${`<text class="f" x="60" y="530" font-size="25" fill="#fff" style="text-anchor:start">${total.toLocaleString('en')} contributions in the last 12 months</text><g transform="translate(1034 522)"><text class="f" x="-14" y="7" font-size="21" fill="#fff" style="text-anchor:end">Quiet day</text>${[1, 2, 3, 4].map((l) => `<use href="#f${l}" x="${(l - 1) * 25 + 4}"/>`).join('')}<text class="f" x="102" y="7" font-size="21" fill="#fff" style="text-anchor:start">Busy day</text></g>`}${beds}`);
}

/* ---------- the four cards: one size, one grid, one set of colours ---------- */
const LOOK = { day: { paper: '#fffaf0', ink: '#0f1d4a', soft: '#5b668f', line: '#eadfc6', main: '#1f5eff', hot: '#f5c723', edge: '#eadfc6' }, night: { paper: '#101b3f', ink: '#ffffff', soft: '#a9b8ea', line: '#26356b', main: '#5a8bff', hot: '#f5c723', edge: '#26356b' } };
const CW = 640, CH = 440, start = 'style="text-anchor:start"', end = 'style="text-anchor:end"';
const card = (c, title, label, style, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CW} ${CH}" role="img" aria-label="${safe(label)}"><style>${fonts}${style}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style><defs><clipPath id="r"><rect width="${CW}" height="${CH}" rx="26"/></clipPath></defs><g clip-path="url(#r)"><rect width="${CW}" height="${CH}" fill="${c.paper}"/>${body}<text class="t" x="36" y="62" font-size="38" fill="${c.ink}" ${start}>${title}</text></g><rect x="1" y="1" width="${CW - 2}" height="${CH - 2}" rx="25" fill="none" stroke="${c.edge}" stroke-width="2"/></svg>\n`;

/* years: the 3D rocket flies along the line */
function yearsCard(c) {
  const list = years.slice(-6), most = Math.max(...list.map((l) => l.n), 1), gap = (CW - 190) / Math.max(list.length - 1, 1), p = list.map((l, i) => [64 + i * gap, 366 - 196 * (l.n / most)]), last = p.at(-1);
  const line = p.reduce((d, [x, y], i) => { if (!i) return `M${x} ${y}`; const [a, b] = p[i - 1], h = (x - a) * 0.45; return `${d}C${a + h} ${b} ${(x - h).toFixed(1)} ${(y + (i === p.length - 1 ? (b - y) * 0.35 : 0)).toFixed(1)} ${x} ${y.toFixed(1)}`; }, '');
  return card(c, 'Contributions by year', `Contributions by year: ${list.map((l) => `${l.y} ${l.n}`).join(', ')}.`, '.go{animation:go 4s ease-in-out infinite alternate}.fire{animation:fire .3s linear infinite alternate}@keyframes go{from{transform:translate(-3px,4px)}to{transform:translate(3px,-4px)}}@keyframes fire{to{transform:scaleY(.75)}}',
    `<defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="${c.main}" stop-opacity=".34"/><stop offset="1" stop-color="${c.main}" stop-opacity="0"/></linearGradient></defs>${[0, 0.5, 1].map((k) => `<path d="M36 ${366 - 196 * k}H${CW - 36}" stroke="${c.line}" stroke-width="2"/>`).join('')}<path d="${line}V366H64Z" fill="url(#a)"/><path d="${line}" fill="none" stroke="${c.main}" stroke-width="7" stroke-linecap="round"/>
${p.map(([x, y], i) => `<text class="f" x="${x}" y="406" font-size="25" fill="${c.soft}">${list[i].y}</text>${i < p.length - 1 ? `<circle cx="${x}" cy="${y}" r="9" fill="${c.paper}" stroke="${c.main}" stroke-width="6"/><text class="t" x="${x}" y="${y - 24}" font-size="34" fill="${c.ink}">${list[i].n}</text>` : ''}`).join('')}
<g transform="translate(${last[0]} ${last[1]}) rotate(38)"><g class="go"><g transform="translate(0 -4)"><path class="fire" d="M-17 0C-18 30-7 42 0 64 7 42 18 30 17 0Z" fill="#ff8a1f"/><path class="fire" d="M-9 0C-10 18-4 25 0 38 4 25 10 18 9 0Z" fill="#fff0a8"/></g><image href="${art('rocket.webp')}" x="-29.500" y="-150" width="59" height="152"/></g></g><text class="t" x="${last[0] + 24}" y="${last[1] + 98}" font-size="58" fill="${c.ink}">${list.at(-1).n}</text>`);
}

/* week: seven bars, the strongest one is yellow */
function weekCard(c) {
  const order = [6, 0, 1, 2, 3, 4, 5].map((i) => week[i]), most = Math.max(...order.map((d) => d.n), 1), best = order.find((d) => d.n === most);
  return card(c, `${best.name} is my strongest day`, `Contributions on each day of the week in the last 12 months: ${order.map((d) => `${d.name} ${d.n}`).join(', ')}.`, '',
    `<path d="M36 366H${CW - 36}" stroke="${c.line}" stroke-width="2"/>${order.map((d, i) => { const x = 74 + i * 82, h = Math.max(12, 218 * (d.n / most)); return `<path d="M${x - 27} 366V${366 - h + 14}a14 14 0 0 1 14-14h26a14 14 0 0 1 14 14V366Z" fill="${d === best ? c.hot : c.main}"/><text class="t" x="${x}" y="${366 - h - 14}" font-size="34" fill="${c.ink}">${d.n}</text><text class="f" x="${x}" y="406" font-size="25" fill="${d === best ? c.ink : c.soft}">${d.name.slice(0, 3)}</text>`; }).join('')}`);
}

/* languages: how many public projects use each one most */
function languagesCard(c) {
  const colour = [c.main, '#e8641b', c.hot, '#19a38c', '#c65fd0'], most = languages[0].n;
  return card(c, 'Languages in my public work', `Main language of my public projects: ${languages.map((l) => `${l.name} ${Math.round(l.share * 100)}%`).join(', ')}.`, '',
    languages.map((l, i) => { const y = 118 + i * 62; return `<text class="f" x="36" y="${y + 9}" font-size="27" fill="${c.ink}" ${start}>${safe(l.name)}</text><rect x="196" y="${y - 13}" width="316" height="26" rx="13" fill="${c.line}"/><rect x="196" y="${y - 13}" width="${Math.max(26, 316 * (l.n / most)).toFixed(1)}" height="26" rx="13" fill="${colour[i]}"/><text class="t" x="${CW - 36}" y="${y + 12}" font-size="36" fill="${c.ink}" ${end}>${Math.round(l.share * 100)}%</text>`; }).join(''));
}

/* milestones: four numbers, and Orgi looks over the edge */
function milestonesCard(c) {
  const list = [[allTime, `contributions since ${new Date(user.createdAt).getUTCFullYear()}`], [active, 'active days in 12 months'], [bestDay, 'on my best day'], [streak, plural(streak, 'day, longest streak', 'days, longest streak')]];
  return card(c, 'Milestones', list.map(([n, l]) => `${n} ${l}`).join(', '), '', `<circle cx="532" cy="348" r="150" fill="${c.main}"/><image href="${art('face.webp')}" x="412" y="206" width="240" height="240"/>${list.map(([n, l], i) => `<text class="t" x="${i ? 36 : 36}" y="${[168, 250, 324, 398][i]}" font-size="${i ? 50 : 92}" fill="${i ? c.ink : c.main}" ${start}>${n.toLocaleString('en')}</text><text class="f" x="${36 + String(n.toLocaleString('en')).length * (i ? 23 : 42) + (i ? 14 : 18)}" y="${[166, 248, 322, 396][i]}" font-size="27" fill="${c.soft}" ${start}>${l}</text>`).join('')}`);
}
mkdirSync(join(root, 'img'), { recursive: true });
/* three doors: each one opens an email */
const door = (c, object, title, words) => card(c, '', `${title}: ${words}`, '', `<image href="${art(`${object}.webp`)}" x="60" y="6" width="520" height="416"/>`).replace(`0 0 ${CW} ${CH}`, `0 0 ${CW} 590`).replaceAll(`height="${CH}"`, 'height="590"').replace(`height="${CH - 2}"`, 'height="588"').replace(/<text class="t" x="36" y="62"[^>]*><\/text>/, `<text class="t" x="320" y="484" font-size="62" fill="${c.ink}">${title}</text><text class="f" x="320" y="538" font-size="33" fill="${c.soft}">${words}</text>`);

/* the visitors' meadow: the newest twelve flowers, with names */
function meadow(night) {
  const shown = visitors.slice(-12), when = night ? 'night' : 'day', M = 1000, H = 470;
  const plants = shown.map((v, i) => { const back = i % 2, x = shown.length > 6 ? 82 + i * 76 : (M / (shown.length + 1)) * (i + 1), y = back ? 192 : 262, most = shown.length > 6 ? 10 : 16, name = v.name.length > most ? `${v.name.slice(0, most - 1)}…` : v.name, w = name.length * 11 + 22, foot = y + 112;
    return [y, `<g class="p" style="animation-delay:-${(i * 0.8).toFixed(1)}s;transform-origin:${x}px ${foot}px"><path d="M${x} ${foot}C${x - 9} ${foot - 40} ${x + 7} ${y + 40} ${x} ${y}" fill="none" stroke="${night ? '#2f7d4a' : '#2c7a1e'}" stroke-width="7" stroke-linecap="round"/><path d="M${x} ${foot - 34}c14-24 34-24 42-20-8 18-24 26-42 20Z" fill="${night ? '#2f7d4a' : '#3b9427'}"/><g transform="translate(${x} ${y}) scale(${[0, 4.3, 3.6, 3.3, 3][COLOURS[v.colour]]})">${flower(COLOURS[v.colour]).replace(/ id="f\d"/, '')}</g></g>`, `<g transform="translate(${Math.min(M - w / 2 - 14, Math.max(w / 2 + 14, x))} ${foot + 24})"><rect x="${-w / 2}" y="-20" width="${w}" height="36" rx="18" fill="#fffaf0"/><text class="f" y="6" font-size="20" fill="#0f1d4a">${safe(name)}</text></g>`]; }).sort((a, b) => a[0] - b[0]), growing = [1, 2].map((k) => plants.map((p) => p[k]).join('')).join(''); // the names lie on top of the stems
  const words = visitors.length ? `${visitors.length.toLocaleString('en')} ${plural(visitors.length, 'visitor has', 'visitors have')} planted a flower` : 'Be the first to plant a flower';
  return svg(H, `The meadow of my visitors. ${words}.`, '.p{animation:p 5s ease-in-out infinite alternate}@keyframes p{from{transform:rotate(-2.500deg)}to{transform:rotate(2.500deg)}}',
    `<defs><linearGradient id="s" x2="0" y2="1">${night ? '<stop stop-color="#0b1438"/><stop offset=".6" stop-color="#2c2f7c"/>' : '<stop stop-color="#2f8bf5"/><stop offset=".5" stop-color="#c9e8ff"/>'}</linearGradient></defs><rect width="${M}" height="${H}" fill="url(#s)"/>${night ? stars : ''}<image href="${art(`meadow-${when}.webp`)}" x="-250" y="-6" width="1500" height="619"/>${shown.length ? '' : `<image href="${art('sleep.webp')}" x="330" y="230" width="340" height="134"${night ? ' style="filter:brightness(.62) saturate(.85)"' : ''}/>`}<text class="t" x="500" y="78" font-size="58" fill="#fff">My visitors’ meadow</text><text class="f" x="500" y="120" font-size="28" fill="#fff">${words}</text>${growing}`).replaceAll(`0 0 ${W} `, `0 0 ${M} `).replace(`<rect width="${W}"`, `<rect width="${M}"`);
}
/* the footer: the night camp of my website */
function footer() {
  const arc = (gold) => [0, 90, 180, 270].map((a) => `<path d="M-104 0A104 104 0 0 ${gold ? 0 : 1} 0-104" transform="rotate(${a})"/>`).join(''), dots = [[0, -104, 5], [104, 0, 5], [0, 104, 5], [-104, 0, 5], [-30, -30, 4], [30, -30, 3.4], [30, 30, 3.4], [-30, 30, 4], [-90, -52, 4], [-52, -90, 3], [52, -90, 3.4], [90, -52, 3.6], [90, 52, 3.4], [52, 90, 4.6], [-52, 90, 3], [-90, 52, 3.6]];
  const z = [[752, 404, 26], [738, 372, 34], [758, 340, 44]].map(([x, y, size], i) => `<text class="t z" style="animation-delay:${i * 0.8}s" x="${x}" y="${y}" font-size="${size}" fill="#9fc9ff">z</text>`).join('');
  const waves = [[210, 742, 90], [470, 768, 130], [640, 728, 70], [820, 790, 150], [1010, 744, 110], [1120, 806, 80], [330, 822, 120], [700, 846, 140]].map(([x, y, w], i) => `<ellipse class="w" style="animation-delay:-${(i * 0.9).toFixed(1)}s" cx="${x}" cy="${y}" rx="${w * 0.3}" ry="1.500" fill="${i % 3 ? '#cfe0ff' : '#ffd98a'}"/>`).join('');
  return svg(898, 'Thank you for visiting. A night camp by a lake: Orgi the goat sleeps on top of the name Jamal in lights. Send me a message.', '.start{text-anchor:start}.d{animation:tw 3.600s ease-in-out infinite}.z{opacity:0;animation:z 4.800s ease-in-out infinite}.w{animation:w 5.600s ease-in-out infinite}.fire{animation:f 1.300s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:center}.shoot{opacity:0;animation:s 11s ease-out infinite}@keyframes tw{50%{opacity:.3}}@keyframes z{0%{opacity:0;transform:translateY(12px)}35%,65%{opacity:1}100%{opacity:0;transform:translateY(-14px)}}@keyframes w{0%,100%{opacity:.05;transform:translateX(-14px)}50%{opacity:.34;transform:translateX(14px)}}@keyframes f{0%{opacity:.55;transform:scale(.94)}40%{opacity:.95}70%{opacity:.65}100%{opacity:1;transform:scale(1.060)}}@keyframes s{0%,60%{opacity:0;transform:translate(0,0)}63%{opacity:1}72%,100%{opacity:0;transform:translate(-300px,130px)}}@media (prefers-reduced-motion:reduce){.z{opacity:.9}.w{opacity:.2}}',
    `<defs><radialGradient id="glow"><stop stop-color="#ffb347" stop-opacity=".62"/><stop offset="1" stop-color="#ff7a1a" stop-opacity="0"/></radialGradient><radialGradient id="core"><stop stop-color="#ffeab0" stop-opacity=".6"/><stop offset="1" stop-color="#ffeab0" stop-opacity="0"/></radialGradient><linearGradient id="tail"><stop stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><image href="${art('camp.webp')}" width="${W}" height="898"/>
<g transform="translate(850 124)"><circle r="44" fill="url(#core)"/><g fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.600">${arc(false)}</g><g fill="none" stroke="#f5c723" stroke-width="2">${arc(true)}</g>${dots.map(([x, y, q], i) => `<circle class="d" style="animation-delay:-${(i * 0.7).toFixed(1)}s" cx="${x}" cy="${y}" r="${q}" fill="${i < 8 ? '#ffe08a' : '#fff'}"/>`).join('')}</g>
<rect class="shoot" x="660" y="60" width="120" height="3" rx="1.500" fill="url(#tail)" transform="rotate(-23 660 60)"/><circle class="fire" cx="297" cy="606" r="92" fill="url(#glow)"/>${z}${waves}
<text class="t start" x="52" y="122" font-size="122" fill="#fff">Thank you</text><text class="t start" x="52" y="232" font-size="122" fill="#fff">for visiting.</text><g transform="translate(52 268)"><rect width="258" height="66" rx="33" fill="#f5c723"/><text class="f" x="129" y="43" font-size="28" fill="#0f1d4a">Send a message</text></g>`);
}
const pictures = { footer: footer(), 'garden-day': garden(false), 'garden-night': garden(true) }; for (const [when, c] of Object.entries(LOOK)) Object.assign(pictures, { [`years-${when}`]: yearsCard(c), [`week-${when}`]: weekCard(c), [`languages-${when}`]: languagesCard(c), [`milestones-${when}`]: milestonesCard(c), [`meadow-${when}`]: meadow(when === 'night'), [`website-${when}`]: door(c, 'laptop', 'A website', 'New, fast and easy to edit'), [`web-app-${when}`]: door(c, 'desk', 'A web app', 'Dashboards and online tools'), [`redesign-${when}`]: door(c, 'redesign', 'A redesign', 'Your old website, new again') });
for (const [name, picture] of Object.entries(pictures)) writeFileSync(join(root, 'img', `${name}.svg`), picture);

/* ---------- the README: the list of repositories ---------- */
const file = join(root, 'README.md'), text = readFileSync(file, 'utf8'), latest = repos.filter((r) => r.primaryLanguage && r.name !== USER).slice(0, 3).map((r) => `<a href="${safe(r.url)}">${safe(r.name.replace(/-+$/, ''))}</a>`).join(' &nbsp;·&nbsp; ');
const next = text.replace(/(<!-- repositories -->)[\s\S]*?(<!-- end -->)/, (_, a, b) => `${a}${latest}${b}`); if (!next.includes(latest)) throw new Error('README.md has no place for the repositories'); writeFileSync(file, next);
console.log({ visitors: visitors.length, planted: done.length, total, allTime, bestDay, bestMonth, week: week.map((d) => d.n).join(' '), years: years.map((l) => l.n).join(' '), active, streak, repositories: user.repositories.totalCount, languages: languages.map((l) => `${l.name} ${l.n}`).join(', ') });
