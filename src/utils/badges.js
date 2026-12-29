import { addDays, differenceInCalendarDays, format, startOfWeek } from 'date-fns'
import { effectiveDay, wallClock, drinkOffset } from './dayBoundary'
import { CALORIES_BY_TYPE, OUNCES_BY_TYPE } from './calories'

// Personal badges, calculated on the phone from the drinks it has. Everything resets each calendar
// year; past years are kept for the trophy shelf. "Night" means the effective day (6am cutoff).

export const TRACKS = [
  { id: 'alcoholic', emoji: '🍺', name: 'Alcoholic', how: 'Drinks this year', unit: 'drinks', levels: [
    [100, "Good ol' fashioned fun."],
    [300, "Getting your money's worth."],
    [600, 'More than the average American adult has in a year.'],
    [1000, "You're quite good at this."],
    [1500, 'Consider setting a limit in Settings.'],
  ] },
  { id: 'volume', emoji: '📅', name: 'Volume Shooter', how: 'Drinking days this year', unit: 'drinking days', levels: [
    [52, 'Once a week, restrained yet social.'],
    [104, 'Twice a week, every week.'],
    [183, 'Boy stop.'],
    [250, "If you're reading this it's too late."],
  ] },
  { id: 'dimaggio', emoji: '⚾', name: 'Joe DiMaggio', how: 'Longest drinking streak', unit: 'days in a row', best: true, levels: [
    [4, 'Long weekend fun.'],
    [7, 'In between jobs?'],
    [14, 'Please no.'],
    [30, 'Call 212-647-1680 (NYC) or 1-800-662-4357 (national).'],
    [56, "Joltin' Joe would be proud. Concerned, but proud."],
  ] },
  { id: 'rules', emoji: '😇', name: 'Rule Follower', how: 'Weeks within your limit', unit: 'weeks within your limit', levels: [
    [4, 'A promising start.'],
    [12, 'Three months of restraint.'],
    [26, 'Half a year of good behavior.'],
    [52, 'Look at you, following rules.'],
  ] },
  { id: 'clean', emoji: '🌱', name: 'Clean Living', how: 'Dry days this year', unit: 'dry days', levels: [
    [100, 'Triple digits of clarity.'],
    [150, 'Your liver sent a thank-you note.'],
    [200, 'Mostly water at this point.'],
    [250, 'Are you even using this app?'],
  ] },
  { id: 'camel', emoji: '🐫', name: 'Camel', how: 'Longest dry streak', unit: 'dry days in a row', best: true, levels: [
    [7, 'Feels good right? The energy and zest for life.'],
    [14, 'Clarity or boredom?'],
    [30, 'Dry January? Gonna keep it going?'],
    [90, 'Midlife crisis alert.'],
  ] },
]

export const BADGES = [
  // Listed easiest to hardest: locked badges show in this order.
  { id: 'firstpour', emoji: '🥂', name: 'First Pour', how: 'Your first drink of the year', caption: 'And so it begins.' },
  { id: 'mixitup', emoji: '✌️', name: 'Mix It Up', how: '2 different drink types in one night', caption: 'Commitment issues.' },
  { id: 'oneanddone', emoji: '☝️', name: 'One and Done', how: 'A night with exactly 1 drink', caption: 'Look at you, pacing yourself.' },
  { id: 'earlynight', emoji: '🛏️', name: 'Early Night', how: 'Drinks on a Friday or Saturday, last one before 10pm', caption: 'Home by 10. Who are you?' },
  { id: 'onehit', emoji: '🎸', name: 'One-Hit Wonder', how: 'Exactly 1 drink on a Friday or Saturday night', caption: 'Played the hit. Went home.' },
  { id: 'taco', emoji: '🌮', name: 'Taco Tuesday', how: 'A drink on a Tuesday', caption: "Rango's rest day, ruined." },
  { id: 'nightcap', emoji: '🌃', name: 'Nightcap', how: 'A drink after midnight', caption: 'One more never hurt anyone. Probably.' },
  { id: 'winedown', emoji: '🛋️', name: 'Wine Down', how: '2 glasses of wine in one night', caption: 'Just one more glass. Then the bottle.' },
  { id: 'doubletap', emoji: '💥', name: 'Double Tap', how: '2 shots in one night', caption: 'Someone said "one round" and lied.' },
  { id: 'daydrinker', emoji: '☀️', name: 'Day Drinker', how: '2 drinks between noon and 5pm on a weekday', caption: "It's 5 o'clock somewhere." },
  { id: 'happyhour', emoji: '🕔', name: 'Happy Hour', how: '2 drinks between 4 and 7pm', caption: 'Half-price wings, full-price decisions.' },
  { id: 'lunch', emoji: '🥪', name: 'Lunch Break', how: 'A drink between noon and 1pm on a weekday', caption: 'Your manager is in this group chat.' },
  { id: 'mondays', emoji: '☕', name: 'Case of the Mondays', how: '3+ drinks on a Monday', caption: "The week can't hurt you if you don't feel it." },
  { id: 'dryrun', emoji: '🏜️', name: 'Dry Run', how: '3 dry days in a row', caption: "Camel's little cousin." },
  { id: 'halfmeasures', emoji: '✂️', name: 'Half Measures', how: 'A finished week with drinks, at half your limit or less', caption: 'Moderation. Look it up.' },
  { id: 'lightweight', emoji: '🪶', name: 'Lightweight', how: 'A finished week with 1 to 3 drinks', caption: "Barely counts. That's the point." },
  { id: 'designated', emoji: '🚗', name: 'Designated Driver', how: 'No drinks on Friday or Saturday of the same weekend', caption: 'Somebody had to. Thank you.' },
  { id: 'weekendsonly', emoji: '🕊️', name: 'Weekends Only', how: 'A finished week with drinks, all of them Friday to Sunday', caption: 'Monday through Thursday, a saint.' },
  { id: 'cocktailhour', emoji: '🍹', name: 'Cocktail Hour', how: '3 cocktails in one night', caption: 'Fancy and a little expensive.' },
  { id: 'fullweekend', emoji: '🗓️', name: 'Full Weekend', how: 'Drinks on Friday, Saturday and Sunday of one weekend', caption: 'Monday is a myth.' },
  { id: 'rainbow', emoji: '🌈', name: 'Taste the Rainbow', how: 'Beer, wine, cocktail and shot in one night', caption: 'Indecisive, or a connoisseur?' },
  { id: 'brunch', emoji: '🥞', name: 'Brunch Club', how: '2 drinks between 10am and 2pm on a weekend', caption: 'Bottomless, presumably.' },
  { id: 'sixpack', emoji: '🍻', name: 'Six Pack', how: '6 beers in a night', caption: 'The warm-up for 9/9/9.' },
  { id: 'twoliter', emoji: '🥤', name: 'Two-Liter', how: '2 liters (68 oz) of drinks in one night', caption: 'Supersized.' },
  { id: 'schoolnight', emoji: '📚', name: 'School Night', how: '4+ drinks on a Sunday–Thursday night', caption: 'You have work tomorrow.' },
  { id: 'twoadays', emoji: '🏋️', name: 'Two-a-Days', how: 'A drink before 5pm and one after 10pm the same night', caption: 'Pacing is for marathons.' },
  { id: 'balldrop', emoji: '🎉', name: 'Ball Drop', how: "A drink on New Year's Eve", caption: 'Out with the old, in with the… same.' },
  { id: 'diary', emoji: '📝', name: 'Dear Diary', how: 'Add a note to 10 drinks', caption: 'Tasting notes: "red".' },
  { id: 'novelist', emoji: '✍️', name: 'Novelist', how: 'A note 50+ characters long', caption: "Nobody's reading this. Except us." },
  { id: 'guinness', emoji: '☘️', name: 'Splitting the G', how: 'Log a Guinness. Write it in the note.', caption: 'Did you split it, or just drink it?' },
  { id: 'doghead', emoji: '🐠', name: 'Doghead', how: 'Log a drink with "fish" in the note', caption: 'Da da da da da.' },
  { id: 'indoor', emoji: '📢', name: 'Indoor Voice', how: 'A note written in ALL CAPS', caption: 'WE CAN HEAR YOU.' },
  { id: 'lastcall', emoji: '🚨', name: 'Last Call', how: 'A drink after 3am', caption: 'Nothing good happens after 2am. You checked anyway.' },
  { id: 'early', emoji: '🌅', name: 'Early Riser', how: '3 drinks between 6am and noon', caption: 'Mimosas count.' },
  { id: 'longweekend', emoji: '🏖️', name: 'Long Weekend', how: 'Drinks Thursday through Sunday, 4 nights in a row', caption: 'You called it a long weekend. Your liver called it a long week.' },
  { id: 'rinse', emoji: '🔂', name: 'Rinse & Repeat', how: 'The same number of drinks (3+) 3 nights in a row', caption: 'Consistency is key. Wrong key.' },
  { id: 'tortoise', emoji: '🐢', name: 'The Tortoise', how: '4+ drinks in a night, at least an hour apart each', caption: 'The hare is passed out in an Uber.' },
  { id: 'roundrobin', emoji: '🐦', name: 'Round Robin', how: 'All 4 drink types in one week', caption: 'A little bit of everything. Mostly everything.' },
  { id: 'mixologist', emoji: '🍸', name: 'Mixologist', how: '5 cocktails in a night', caption: 'Your bartender knows your name.' },
  { id: 'psycho', emoji: '🔪', name: 'Psychopath', how: '5 shots in a night', caption: 'Who hurt you?' },
  { id: 'bottle', emoji: '🍾', name: 'Bottle Service', how: '5 glasses of wine in one night, a whole bottle', caption: '"We\'re splitting it." Nobody split it.' },
  { id: 'tasting', emoji: '✈️', name: 'Tasting Flight', how: '5 drinks with 5 different notes in one night', caption: 'A connoisseur, or just indecisive.' },
  { id: 'precision', emoji: '🎯', name: 'Precision Engineering', how: 'A week exactly at your limit', caption: 'Not one drink more.' },
  { id: 'scaries', emoji: '😱', name: 'Sunday Scaries', how: 'Drinks on 4 Sundays in a row', caption: 'Monday you is going to hate Sunday you.' },
  { id: 'double', emoji: '🔟', name: 'Double Digits', how: '10+ drinks in a night', caption: 'Hydrate. Please.' },
  { id: 'dailyvalue', emoji: '🏷️', name: 'Daily Value', how: '2,000+ calories of drinks in one night', caption: "That's a whole day of food. In one night." },
  { id: 'nines', emoji: '🌭', name: '9/9/9', how: '9 beers in a night', caption: 'Nine beers. Nine. Beers.' },
  { id: 'hairdog', emoji: '🐕', name: 'Hair of the Dog', how: 'A drink before noon the morning after a 10+ night', caption: 'Science says no. You said yes.' },
  { id: 'winemom', emoji: '🍷', name: 'Wine Mom', how: '10 glasses of wine in a week', caption: "It's not a problem, it's self-care." },
  { id: 'keg', emoji: '🛢️', name: 'Tapped the Keg', how: '165 beers this year, a full keg', caption: 'Somebody flip it.' },
  { id: 'hattrick', emoji: '🎩', name: 'Hat Trick', how: 'Three 5+ nights in one week', caption: 'A personal best nobody asked for.' },
  { id: 'metronome', emoji: '⏲️', name: 'Metronome', how: 'Exactly 1 drink a night, 7 nights in a row', caption: 'A perfectly calibrated machine.' },
  { id: 'cruise', emoji: '🧊', name: 'Cruise Control', how: '4 weeks in a row within your limit', caption: 'Four weeks without a group-chat apology.' },
  { id: 'offseason', emoji: '🏝️', name: 'Off-Season', how: 'A full calendar month with 8 drinks or fewer', caption: 'Your bartender filed a missing person report.' },
  { id: 'steady', emoji: '📏', name: 'Steady Eddie', how: 'A week with 4+ nights out, none over 3 drinks', caption: 'Out every night, never a mess. Suspicious.' },
  { id: 'crescendo', emoji: '📈', name: 'Crescendo', how: '4 nights in a row, each more than the last (10+ total)', caption: 'Every night, a little louder.' },
  { id: 'decrescendo', emoji: '📉', name: 'Decrescendo', how: '4 nights in a row with drinks, each fewer than the last', caption: "Crescendo's responsible sibling." },
  { id: 'speedrun', emoji: '⏱️', name: 'Speedrun', how: 'Go past your weekly limit before Friday', caption: 'Everyone has a cheat week.' },
  { id: 'backtoback', emoji: '🦉', name: 'Back-to-Back', how: 'Go past your weekly limit 2 weeks in a row', caption: "Back to back, and you're not even sorry." },
  { id: 'bounceback', emoji: '🔄', name: 'Bounce Back', how: 'A week at half your limit or less, right after a week over it', caption: 'Last week never happened.' },
  { id: 'halflife', emoji: '☢️', name: 'Half-Life', how: '3 weeks in a row, each half the one before or less (starting at 8+)', caption: 'Decaying responsibly.' },
  { id: 'frat', emoji: '🏠', name: 'Frat Party', how: '20 beers in a week', caption: 'Rush week never ended.' },
  { id: 'fifth', emoji: '⚖️', name: 'Taking the Fifth', how: 'A fifth of liquor in a week (17 shots and cocktails)', caption: 'You have the right to remain silent.' },
  { id: 'king', emoji: '👑', name: 'King of the Hill', how: 'Win a week on the Board', caption: 'Heavy is the head.', needsAccount: true },
  { id: 'passport', emoji: '🛂', name: 'Passport Stamp', how: 'A drink logged outside US time zones', caption: "Customs didn't ask about this." },
  { id: 'jetlag', emoji: '🌍', name: 'Jet Lag', how: 'Drinks in 2 time zones (2+ hours apart) in one week', caption: 'Your body has no idea what time it is. Neither do we.' },
  { id: 'rack', emoji: '3️⃣0️⃣', name: "That's a Rack", how: '30 drinks in a week', caption: 'You probably blew past your limit. How we feeling?' },
  { id: 'detox', emoji: '🧘', name: 'Detox', how: 'A full dry week right after a 30+ week', caption: 'The pendulum swings.' },
  { id: 'heathen', emoji: '😈', name: 'Heathen', how: 'Go past your weekly limit in one night', caption: 'A whole week, gone in a night.' },
  { id: 'hands40', emoji: '4️⃣0️⃣', name: '40 Hands', how: '40 drinks in a week', caption: 'The biggest week for most. Many never come close.' },
  { id: 'habit', emoji: '🔁', name: 'Creature of Habit', how: '50 of the same drink type in a row, no switching', caption: 'Ever thought about branching out?' },
  { id: 'dd2', emoji: '🏀', name: 'Double-Double', how: '10+ of two drink types in one week', caption: 'Stuffing the stat sheet.' },
  { id: 'dd3', emoji: '⛹️', name: 'Triple-Double', how: '10+ of three drink types in one week', caption: 'Westbrook would be proud.' },
  { id: 'dd4', emoji: '🐐', name: 'Quadruple-Double', how: '10+ of all four drink types in one week', caption: 'Only four NBA players have ever done this.' },
  { id: 'saratoga', emoji: '5️⃣0️⃣', name: 'Saratoga 50', how: '50 drinks in a week', caption: 'Where were you when Rango dropped 50 in Saratoga?' },
  { id: 'ruth', emoji: '6️⃣0️⃣', name: "'27 Ruth", how: '60 drinks in a week', caption: 'The Bambino hit 60 on hot dogs and beer. Your turn.' },
  { id: 'bonds', emoji: '7️⃣0️⃣', name: "'01 Bonds", how: '70 drinks in a week', caption: "Barry did it with heroic amounts of PEDs. You'll likely need the same." },
  { id: 'kobe', emoji: '8️⃣0️⃣', name: "'06 Kobe", how: '80 drinks in a week', caption: 'Kobe dropped 81 on Toronto. Mamba mentality.' },
  { id: 'gretzky', emoji: '9️⃣0️⃣', name: "'82 Gretzky", how: '90 drinks in a week', caption: 'The Great One scored 92 goals in a season. You needed a week.' },
  { id: 'wilt', emoji: '💯', name: "'62 Wilt", how: '100 drinks in a week', caption: 'Wilt dropped 100 in Hershey. He had other records too.' },
  // Secret: the name shows, but not how to earn it until you do.
  { id: 'huo', emoji: '😤', name: 'The Huo', how: '3 shots within an hour', caption: 'Get angry. Channel your inner incel.', secret: true },
  { id: 'nakturnal', emoji: '🌙', name: 'Nak-turnal', how: '4 drinks between 1am and 6am', caption: 'Late night, when you need my love.', secret: true },
  { id: 'fullhouse', emoji: '🃏', name: 'Rango Full House', how: '3 beers and 2 cocktails within an hour', caption: 'Got a little Babu in you?', secret: true },
  { id: 'bucket', emoji: '🪣', name: 'The Bucket', how: '15 nights of exactly 1 drink', caption: 'A responsible parent.', secret: true },
  { id: 'neil', emoji: '👒', name: 'Neil Meal', how: 'Drinks in 10 different hours of one night', caption: 'Soho House → Deep Brooklyn → Blasket', secret: true },
  { id: 'comeback', emoji: '🧟', name: 'Comeback Kid', how: 'A drink after 30+ dry days', caption: "Well, that didn't last.", secret: true },
  { id: 'billy', emoji: '🩸', name: 'Blackout Billy', how: '15 drinks in a night, 10 of them beers', caption: 'Are you leaking blood yet?', secret: true },
  { id: 'wineland', emoji: '🍷', name: 'Alice in Wineland', how: '10 drinks in one week, not a single beer', caption: 'Beer is for boys.', secret: true },
  { id: 'jonny', emoji: '💵', name: 'Jonny Cash', how: 'Top the Board 3 weeks in a row', caption: 'Got cash?', secret: true, needsAccount: true },
]

const key = d => format(d, 'yyyy-MM-dd')
const monday = d => startOfWeek(d, { weekStartsOn: 1 })
const levelOf = (value, levels) => levels.filter(([at]) => value >= at).length

// kingWeeks: Mondays (Date) of weeks this person won on the Board, or null if unknown (signed out).
export function badgesForYear(drinks, year, { limit, kingWeeks = null, now = new Date() } = {}) {
  const today = effectiveDay(now)
  const isCurrent = year === today.getFullYear()
  const yearStart = new Date(year, 0, 1)
  const yearEnd = new Date(year, 11, 31)
  const lastCompleteDay = isCurrent ? addDays(today, -1) : yearEnd

  // day: the night it counts toward. at: the clock where it was logged. ms: the real moment.
  const all = drinks.map(d => ({ ...d, day: effectiveDay(d), at: wallClock(d), ms: new Date(d.timestamp).getTime() }))
  const firstEver = all.length ? new Date(Math.min(...all.map(d => d.day))) : null
  const yd = all.filter(d => d.day.getFullYear() === year && d.day <= today).sort((a, b) => a.ms - b.ms)

  const nights = new Map() // key -> { date, n }
  for (const d of yd) {
    const k = key(d.day)
    if (!nights.has(k)) nights.set(k, { date: d.day, n: 0 })
    nights.get(k).n++
  }
  const nightList = [...nights.values()].sort((a, b) => a.date - b.date)

  // Streaks: best run of drinking days, and best run of dry days counted from the later of Jan 1 or
  // the first drink ever logged (days before someone started using the app aren't "dry").
  let bestStreak = 0, run = 0
  nightList.forEach((nt, i) => {
    run = i && differenceInCalendarDays(nt.date, nightList[i - 1].date) === 1 ? run + 1 : 1
    bestStreak = Math.max(bestStreak, run)
  })
  const earned = {}
  const earn = (id, date) => { if (!earned[id]) earned[id] = date }

  let bestDry = 0
  if (firstEver) {
    const dryStart = firstEver > yearStart ? firstEver : yearStart
    let prev = addDays(dryStart, -1)
    for (const nt of nightList) {
      if (nt.date < dryStart) continue
      const gap = differenceInCalendarDays(nt.date, prev) - 1
      bestDry = Math.max(bestDry, gap)
      if (gap >= 30) earn('comeback', nt.date)
      if (gap >= 3) earn('dryrun', addDays(prev, 3))
      prev = nt.date
    }
    if (lastCompleteDay >= dryStart) {
      const trailing = differenceInCalendarDays(lastCompleteDay, prev)
      bestDry = Math.max(bestDry, trailing)
      if (trailing >= 3) earn('dryrun', addDays(prev, 3))
    }
  }

  // Walk drinks in time order; badges are earned at the drink that crosses the threshold.
  const night = new Map(), week = new Map(), happy = new Map(), morning = new Map(), late = new Map(), afternoon = new Map(), brunch = new Map()
  let noted = 0, yearBeers = 0
  const HOUR = 60 * 60 * 1000
  let habitType = null, habitRun = 0
  // Best so far this year toward each count-based badge, for the "7 / 10" progress on locked ones.
  const best = {}
  const bump = (id, v) => { if (v > (best[id] || 0)) best[id] = v }
  // Adds a drink to its night and its Mon–Sun week.
  const tally = d => {
    const k = key(d.day), wk = key(monday(d.day))
    const nt = night.get(k) || { n: 0, beer: 0, wine: 0, cocktail: 0, shot: 0, types: new Set(), notes: new Set(), cal: 0, oz: 0 }
    nt.n++; nt[d.type] = (nt[d.type] || 0) + 1; nt.types.add(d.type); night.set(k, nt)
    const w = week.get(wk) || { beer: 0, wine: 0, bigNights: 0, n: 0, monThu: 0, types: new Set(), over: null, liquor: 0, zones: new Set(), firstCur: null }
    w[d.type] = (w[d.type] || 0) + 1
    w.n++
    w.types.add(d.type)
    if (d.type === 'shot' || d.type === 'cocktail') w.liquor++
    if (Number.isFinite(d.tzOffset)) w.zones.add(drinkOffset(d))
    nt.cal += CALORIES_BY_TYPE[d.type] || 0
    nt.oz += OUNCES_BY_TYPE[d.type] || 0
    if (limit > 0 && w.n === limit + 1) w.over = d.day // the drink that pushed the week past the limit
    if (d.day.getDay() >= 1 && d.day.getDay() <= 4) w.monThu++ // Monday to Thursday nights
    if (nt.n === 5) w.bigNights++
    week.set(wk, w)
    return { k, wk, nt, w }
  }
  // New Year's week counts in full: last year's drinks from the same Mon–Sun week go into the week
  // totals first (they earn nothing themselves), so a week across New Year's isn't split in two.
  all.filter(d => d.day < yearStart && d.day >= monday(yearStart)).sort((a, b) => a.ms - b.ms).forEach(tally)

  yd.forEach((d, idx) => {
    const { k, nt, w } = tally(d)
    if (!w.firstCur) w.firstCur = d.day
    yearBeers += d.type === 'beer' ? 1 : 0

    if (nt.types.size === 4) earn('rainbow', d.day)
    if (w.types.size === 4) earn('roundrobin', d.day)
    if (nt.wine >= 2) earn('winedown', d.day)
    if (nt.shot >= 2) earn('doubletap', d.day)
    if (nt.cocktail >= 3) earn('cocktailhour', d.day)
    const note = (d.description || '').trim().toLowerCase()
    if (note && note !== 'backfill') nt.notes.add(note)
    if (note.includes('guinness')) earn('guinness', d.day)
    if (note.includes('fish')) earn('doghead', d.day) // any word with fish in it
    if (note.length >= 50) earn('novelist', d.day)
    bump('novelist', note.length)
    // ALL CAPS: 8+ letters and no lowercase, so short ones like "IPA" or "PBR" don't count.
    const raw = (d.description || '').trim(), letters = raw.replace(/[^a-zA-Z]/g, '')
    if (letters.length >= 8 && letters === letters.toUpperCase()) earn('indoor', d.day)
    if (nt.oz >= 67.6) earn('twoliter', d.day)
    if (nt.cal >= 2000) earn('dailyvalue', d.day)
    if (nt.wine >= 5) earn('bottle', d.day)
    if (w.liquor >= 17) earn('fifth', d.day)
    if (yearBeers >= 165) earn('keg', d.day)
    const zones = [...w.zones]
    if (zones.length > 1 && Math.max(...zones) - Math.min(...zones) >= 120) earn('jetlag', d.day) // 2+ hours, so daylight saving doesn't count
    if (nt.notes.size >= 5) earn('tasting', d.day)
    if (nt.beer >= 9) earn('nines', d.day)
    if (nt.shot >= 5) earn('psycho', d.day)
    if (nt.cocktail >= 5) earn('mixologist', d.day)
    if (nt.n >= 10) earn('double', d.day)
    if (limit > 0 && nt.n > limit) earn('heathen', d.day)
    if (w.beer >= 20) earn('frat', d.day)
    if (w.wine >= 10) earn('winemom', d.day)
    if (w.bigNights >= 3) earn('hattrick', d.day)
    for (const [bid, n] of [['rack', 30], ['hands40', 40], ['saratoga', 50], ['ruth', 60], ['bonds', 70], ['kobe', 80], ['gretzky', 90], ['wilt', 100]]) {
      if (w.n >= n) earn(bid, d.day)
      bump(bid, w.n)
    }
    if (limit > 0 && w.monThu > limit) earn('speedrun', d.day)
    bump('speedrun', w.monThu)
    // Outside US time zones (New York through Hawaii: 240 to 600 minutes behind UTC). Only drinks that
    // saved their zone count, so older drinks never do.
    if (Number.isFinite(d.tzOffset) && (drinkOffset(d) < 240 || drinkOffset(d) > 600)) earn('passport', d.day)
    const tens = ['beer', 'wine', 'cocktail', 'shot'].filter(t => w[t] >= 10).length
    if (tens >= 2) earn('dd2', d.day)
    if (tens >= 3) earn('dd3', d.day)
    if (tens >= 4) earn('dd4', d.day)
    if (d.day.getDay() === 1 && nt.n >= 3) earn('mondays', d.day)
    if (idx === 0) earn('firstpour', d.day)
    if (nt.types.size >= 2) earn('mixitup', d.day)
    if (nt.beer >= 6) earn('sixpack', d.day)
    if (d.day.getDay() === 2) earn('taco', d.day)
    if (d.day.getMonth() === 11 && d.day.getDate() === 31) earn('balldrop', d.day)
    if (d.day.getDay() <= 4 && nt.n >= 4) earn('schoolnight', d.day) // Sunday to Thursday nights
    if (d.day.getDay() <= 4) bump('schoolnight', nt.n)
    if (d.description && d.description.trim() && d.description !== 'backfill') {
      noted++
      if (noted >= 10) earn('diary', d.day)
      bump('diary', noted)
    }
    // By the clock where it was logged: weekday afternoons (noon–5pm) and weekend brunch (10am–2pm).
    const clockDay = format(d.at, 'yyyy-MM-dd'), h = d.at.getHours(), wd = d.at.getDay()
    if (wd >= 1 && wd <= 5 && h >= 12 && h < 17) {
      const c = (afternoon.get(clockDay) || 0) + 1
      afternoon.set(clockDay, c)
      if (c >= 2) earn('daydrinker', d.day)
      bump('daydrinker', c)
    }
    if ((wd === 0 || wd === 6) && h >= 10 && h < 14) {
      const c = (brunch.get(clockDay) || 0) + 1
      brunch.set(clockDay, c)
      if (c >= 2) earn('brunch', d.day)
      bump('brunch', c)
    }
    bump('twoliter', Math.round(nt.oz)); bump('dailyvalue', nt.cal); bump('bottle', nt.wine); bump('fifth', w.liquor); bump('keg', yearBeers)
    bump('roundrobin', w.types.size); bump('winedown', nt.wine); bump('doubletap', nt.shot); bump('cocktailhour', nt.cocktail); bump('tasting', nt.notes.size)
    bump('rainbow', nt.types.size); bump('nines', nt.beer); bump('psycho', nt.shot); bump('mixologist', nt.cocktail)
    bump('double', nt.n); bump('heathen', nt.n); bump('frat', w.beer); bump('winemom', w.wine); bump('hattrick', w.bigNights)
    bump('dd2', tens); bump('dd3', tens); bump('dd4', tens)
    if (d.day.getDay() === 1) bump('mondays', nt.n)

    // 6am to noon on the clock: the morning after the cutoff, not the tail end of last night.
    const hour = d.at.getHours()
    if (hour < 6) earn('nightcap', d.day)          // midnight to 6am, still last night
    if (hour >= 22 || hour < 6) nt.late10 = true   // for Early Night
    if (hour >= 3 && hour < 6) earn('lastcall', d.day)
    if (wd >= 1 && wd <= 5 && hour === 12) earn('lunch', d.day)
    // Hair of the Dog: a 6am–noon drink, the morning after a 10+ night (that night is already over).
    if (hour >= 6 && hour < 12 && (night.get(key(addDays(d.day, -1)))?.n || 0) >= 10) earn('hairdog', d.day)
    if (hour >= 16 && hour < 19) {
      const c = (happy.get(clockDay) || 0) + 1
      happy.set(clockDay, c)
      if (c >= 2) earn('happyhour', d.day)
      bump('happyhour', c)
    }
    // Two-a-Days: same night, one drink before 5pm and one from 10pm on (after midnight counts too).
    if (hour >= 6 && hour < 17) nt.early = true
    if (hour >= 22 || hour < 6) nt.late = true
    if (nt.early && nt.late) earn('twoadays', d.day)
    if (hour >= 6 && hour < 12) {
      const m = (morning.get(k) || 0) + 1
      morning.set(k, m)
      if (m >= 3) earn('early', d.day)
      bump('early', m)
    }

    // Clock-based windows ending at this drink. yd is in time order, so look back from here.
    let shots = 0, beers = 0, cocktails = 0
    for (let j = idx; j >= 0 && d.ms - yd[j].ms <= HOUR; j--) {
      const e = yd[j]
      if (e.type === 'shot') shots++
      if (e.type === 'beer') beers++
      if (e.type === 'cocktail') cocktails++
    }
    if (shots >= 3) earn('huo', d.day)
    if (beers >= 3 && cocktails >= 2) earn('fullhouse', d.day)
    if (nt.n >= 15 && nt.beer >= 10) earn('billy', d.day)
    nt.hours = nt.hours || new Set(); nt.hours.add(hour)
    if (nt.hours.size >= 10) earn('neil', d.day)
    if (hour >= 1 && hour < 6) {
      const lk = format(d.at, 'yyyy-MM-dd'), c = (late.get(lk) || 0) + 1
      late.set(lk, c)
      if (c >= 4) earn('nakturnal', d.day)
    }

    if (nt.lastMs != null && d.ms - nt.lastMs < HOUR) nt.fast = true // for The Tortoise
    nt.lastMs = d.ms

    habitRun = d.type === habitType ? habitRun + 1 : 1
    habitType = d.type
    if (habitRun >= 50) earn('habit', d.day)
    bump('habit', habitRun)
  })

  // Finished nights only: tonight could still turn into two.
  const oneDrinkNights = nightList.filter(nt => nt.n === 1 && nt.date <= lastCompleteDay)
  if (oneDrinkNights.length) earn('oneanddone', oneDrinkNights[0].date)
  if (oneDrinkNights.length >= 15) earn('bucket', oneDrinkNights[14].date)

  // Crescendo: 4 nights in a row, each with more drinks than the night before, 10+ across the run.
  let climb = 0
  nightList.forEach((nt, i) => {
    const prev = nightList[i - 1]
    climb = prev && differenceInCalendarDays(nt.date, prev.date) === 1 && nt.n > prev.n ? climb + 1 : 1
    if (climb >= 4 && nightList.slice(i - 3, i + 1).reduce((t, x) => t + x.n, 0) >= 10) earn('crescendo', nt.date)
    bump('crescendo', Math.min(climb, 4))
  })

  // Designated Driver: a dry Friday and Saturday of the same weekend, both over, since you started logging.
  if (firstEver) {
    const from = firstEver > yearStart ? firstEver : yearStart
    for (let fri = addDays(from, (5 - from.getDay() + 7) % 7); addDays(fri, 1) <= lastCompleteDay; fri = addDays(fri, 7)) {
      if (!nights.has(key(fri)) && !nights.has(key(addDays(fri, 1)))) { earn('designated', addDays(fri, 1)); break }
    }
  }
  // Early Night: a finished Friday or Saturday night with drinks, none at 10pm or later.
  for (const nt of nightList) {
    if (nt.date > lastCompleteDay || (nt.date.getDay() !== 5 && nt.date.getDay() !== 6)) continue
    if (!night.get(key(nt.date))?.late10) { earn('earlynight', nt.date); break }
  }

  // Patterns across finished nights in a row (tonight's count could still change).
  const done = nightList.filter(nt => nt.date <= lastCompleteDay)
  const runOf = (i, len) => {
    if (i + 1 < len) return null
    const r = done.slice(i + 1 - len, i + 1)
    return r.every((x, j) => !j || differenceInCalendarDays(x.date, r[j - 1].date) === 1) ? r.map(x => x.n) : null
  }
  done.forEach((nt, i) => {
    const r4 = runOf(i, 4)
    if (r4 && r4.every((n, j) => !j || n < r4[j - 1])) earn('decrescendo', nt.date)
    if (nt.n >= 4 && !night.get(key(nt.date))?.fast) earn('tortoise', nt.date)
    if (nt.n === 1 && (nt.date.getDay() === 5 || nt.date.getDay() === 6)) earn('onehit', nt.date)
  })
  done.forEach((nt, i) => {
    const r3 = runOf(i, 3), r7 = runOf(i, 7)
    if (r3 && r3[0] >= 3 && r3.every(n => n === r3[0])) earn('rinse', nt.date)
    if (r7 && r7.every(n => n === 1)) earn('metronome', nt.date)
  })
  let single = 0
  done.forEach((nt, i) => {
    single = nt.n === 1 ? (i && done[i - 1].n === 1 && differenceInCalendarDays(nt.date, done[i - 1].date) === 1 ? single + 1 : 1) : 0
    bump('metronome', Math.min(single, 7))
  })

  // Detox: a Mon–Sun week with no drinks, finished, right after a 30+ week.
  for (const [wk, w] of week) {
    if (w.n < 30) continue
    const next = addDays(new Date(wk + 'T00:00'), 7)
    if (addDays(next, 6) <= lastCompleteDay && !week.has(key(next))) earn('detox', addDays(next, 6))
  }

  // Full Weekend (Fri–Sun) and Long Weekend (Thu–Sun), counted from the Friday or Thursday.
  for (const nt of nightList) {
    const has = n => nights.has(key(addDays(nt.date, n)))
    if (nt.date.getDay() === 5) {
      const run = 1 + (has(1) ? 1 + (has(2) ? 1 : 0) : 0)
      if (run === 3) earn('fullweekend', addDays(nt.date, 2))
      bump('fullweekend', run)
    }
    if (nt.date.getDay() === 4) {
      let run = 1
      while (run < 4 && has(run)) run++
      if (run === 4) earn('longweekend', addDays(nt.date, 3))
      bump('longweekend', run)
    }
  }

  // Back-to-Back: two weeks in a row past the limit, earned when the second one goes over.
  if (limit > 0) {
    const overWeeks = [...week.entries()].filter(([, w]) => w.over).map(([wk, w]) => ({ mon: new Date(wk + 'T00:00'), over: w.over, firstCur: w.firstCur })).sort((a, b) => a.mon - b.mon)
    let overRun = 0
    overWeeks.forEach((o, i) => {
      overRun = i && differenceInCalendarDays(o.mon, overWeeks[i - 1].mon) === 7 ? overRun + 1 : 1
      // A week that went over last year (New Year's week) earns this year from its first drink this year.
      const when = o.over >= yearStart ? o.over : o.firstCur
      if (overRun >= 2 && when) earn('backtoback', when)
      bump('backtoback', Math.min(overRun, 2))
    })
  }

  const sundays = nightList.filter(nt => nt.date.getDay() === 0)
  let sundayRun = 0
  sundays.forEach((s, i) => {
    sundayRun = i && differenceInCalendarDays(s.date, sundays[i - 1].date) === 7 ? sundayRun + 1 : 1
    if (sundayRun >= 4) earn('scaries', s.date)
    bump('scaries', sundayRun)
  })

  // Finished weeks that belong to this year (by their Thursday), from when the person started logging.
  let weeksWithin = 0, cruiseRun = 0
  // Drinks per night across all years (counted once), so week totals don't rescan every drink.
  const perDay = new Map()
  const beerDays = new Set()
  for (const d of all) { const k = key(d.day); perDay.set(k, (perDay.get(k) || 0) + 1); if (d.type === 'beer') beerDays.add(k) }
  const weekNights = mon => [0, 1, 2, 3, 4, 5, 6].map(i => perDay.get(key(addDays(mon, i))) || 0)
  const weekTotal = mon => weekNights(mon).reduce((t, n) => t + n, 0)
  if (firstEver) {
    for (let mon = monday(firstEver > yearStart ? firstEver : yearStart); addDays(mon, 6) <= lastCompleteDay; mon = addDays(mon, 7)) {
      if (addDays(mon, 3).getFullYear() !== year) continue
      const sun = addDays(mon, 6)
      const total = weekTotal(mon)
      // The good-behavior week badges skip a first week that started before you did (it's half empty).
      const fullWeek = mon >= firstEver
      if (fullWeek && total >= 1 && total <= 3) earn('lightweight', sun)
      const nightsOfWeek = weekNights(mon), perNight = nightsOfWeek.filter(n => n > 0)
      if (fullWeek && total >= 1 && nightsOfWeek.slice(0, 4).every(n => n === 0)) earn('weekendsonly', sun) // Mon–Thu all dry
      // Half-Life: this week and the two before, each at most half the one before, starting at 8+.
      const w1 = weekTotal(addDays(mon, -14)), w2 = weekTotal(addDays(mon, -7))
      if (w1 >= 8 && w2 <= w1 / 2 && total <= w2 / 2 && addDays(mon, -14) >= firstEver) earn('halflife', sun)
      if (fullWeek && perNight.length >= 4 && Math.max(...perNight) <= 3) earn('steady', sun)
      // Alice in Wineland: a finished week with 10+ drinks and no beer at all that week.
      if (total >= 10 && [0, 1, 2, 3, 4, 5, 6].every(i => !beerDays.has(key(addDays(mon, i))))) earn('wineland', sun)
      if (!(limit > 0)) continue
      if (total <= limit) weeksWithin++
      if (total === limit) earn('precision', sun)
      if (fullWeek && total >= 1 && total <= limit / 2) earn('halfmeasures', sun)
      // Bounce Back: the week before went over (that week can sit before the person started or last year).
      if (total <= limit / 2 && weekTotal(addDays(mon, -7)) > limit) earn('bounceback', sun)
      cruiseRun = !fullWeek ? 0 : total <= limit ? cruiseRun + 1 : 0
      if (cruiseRun >= 4) earn('cruise', sun)
      bump('cruise', Math.min(cruiseRun, 4))
    }
  }

  // Off-Season: a whole calendar month (after you started logging, and already over) with 8 or fewer.
  if (firstEver) {
    for (let m = 0; m < 12; m++) {
      const start = new Date(year, m, 1), end = new Date(year, m + 1, 0)
      if (start < firstEver || end > lastCompleteDay) continue
      let n = 0
      for (let d = start; d <= end; d = addDays(d, 1)) n += perDay.get(key(d)) || 0
      if (n <= 8) { earn('offseason', end); break }
    }
  }

  if (kingWeeks) {
    const won = kingWeeks.filter(mon => addDays(mon, 3).getFullYear() === year).sort((a, b) => a - b)
    if (won.length) earn('king', addDays(won[0], 6))
    let streak = 0
    won.forEach((mon, i) => {
      streak = i && differenceInCalendarDays(mon, won[i - 1]) === 7 ? streak + 1 : 1
      if (streak >= 3) earn('jonny', addDays(mon, 6))
    })
  }

  let dryDays = 0
  if (firstEver) {
    const from = firstEver > yearStart ? firstEver : yearStart
    if (lastCompleteDay >= from) dryDays = differenceInCalendarDays(lastCompleteDay, from) + 1 - nightList.filter(nt => nt.date >= from && nt.date <= lastCompleteDay).length
  }

  const values = {
    alcoholic: yd.length,
    volume: nightList.length,
    dimaggio: bestStreak,
    camel: bestDry,
    clean: dryDays,
    rules: weeksWithin,
  }

  // Goal and unit for the progress line on each count-based badge's card.
  const goals = {
    rainbow: [4, 'drink types in a night'], nines: [9, 'beers in a night'], psycho: [5, 'shots in a night'],
    mixologist: [5, 'cocktails in a night'], double: [10, 'drinks in a night'], frat: [20, 'beers in a week'],
    winemom: [10, 'wines in a week'], hattrick: [3, '5+ nights in a week'], mondays: [3, 'drinks on a Monday'],
    early: [3, 'morning drinks'], winedown: [2, 'wines in a night'], doubletap: [2, 'shots in a night'], happyhour: [2, 'happy hour drinks'],
    cocktailhour: [3, 'cocktails in a night'], fullweekend: [3, 'nights of one weekend'], longweekend: [4, 'nights Thursday to Sunday'],
    roundrobin: [4, 'drink types in a week'], tasting: [5, 'different notes in a night'],
    novelist: [50, 'characters in a note'], twoliter: [68, 'oz in a night'], dailyvalue: [2000, 'calories in a night'],
    bottle: [5, 'wines in a night'], fifth: [17, 'shots and cocktails in a week'], cruise: [4, 'weeks in a row within your limit'], keg: [165, 'beers this year'], metronome: [7, 'one-drink nights in a row'], sixpack: [6, 'beers in a night'], schoolnight: [4, 'drinks on a Sunday–Thursday night'],
    diary: [10, 'drinks with a note'], daydrinker: [2, 'weekday afternoon drinks'], brunch: [2, 'weekend brunch drinks'],
    dryrun: [3, 'dry days in a row'], crescendo: [4, 'rising nights in a row'], habit: [50, 'of the same drink in a row'], scaries: [4, 'Sundays in a row'],
    dd2: [2, 'types at 10+ in a week'], dd3: [3, 'types at 10+ in a week'], dd4: [4, 'types at 10+ in a week'],
    rack: [30, 'drinks in a week'], hands40: [40, 'drinks in a week'], saratoga: [50, 'drinks in a week'],
    ruth: [60, 'drinks in a week'], bonds: [70, 'drinks in a week'],
    kobe: [80, 'drinks in a week'], gretzky: [90, 'drinks in a week'], wilt: [100, 'drinks in a week'],
    ...(limit > 0 && { heathen: [limit + 1, 'drinks in a night'], speedrun: [limit + 1, 'drinks Monday to Thursday'], backtoback: [2, 'weeks in a row over your limit'] }),
  }
  best.dryrun = bestDry

  // Live progress: what you could still finish right now (tonight, this week, a streak still going,
  // or a year total). Only for the current year. Badges missing here have nothing live to show.
  const live = {}
  if (isCurrent) {
    const tn = night.get(key(today)) || {}, tw = week.get(key(monday(today))) || {}
    const lastWeek = week.get(key(addDays(monday(today), -7)))
    const clockToday = format(now, 'yyyy-MM-dd'), dow = today.getDay(), nowHour = now.getHours()
    const lastNight = nightList[nightList.length - 1]
    // Nights drunk so far in this weekend's run (e.g. Fri, Sat, Sun). 0 if a past night was skipped,
    // since the run can't happen anymore; tonight can still be empty.
    const weekendSoFar = days => {
      const i = days.indexOf(dow)
      if (i < 0) return 0
      let n = 0
      for (let j = 0; j <= i; j++) {
        if (nights.has(key(addDays(today, j - i)))) n++
        else if (j < i) return 0
      }
      return n
    }
    // Hat Trick needs three 5+ nights this week: only live if enough nights are left (tonight counts
    // unless it's already a 5+ night).
    const nightsLeft = 7 - ((dow + 6) % 7)
    const hatTrickLive = (tw.bigNights || 0) + nightsLeft - ((tn.n || 0) >= 5 ? 1 : 0) >= 3 ? tw.bigNights : 0
    Object.assign(live, {
      rainbow: tn.types?.size, nines: tn.beer, psycho: tn.shot, mixologist: tn.cocktail, double: tn.n, heathen: tn.n,
      sixpack: tn.beer, winedown: tn.wine, doubletap: tn.shot, cocktailhour: tn.cocktail, tasting: tn.notes?.size,
      twoliter: tn.oz && Math.round(tn.oz), dailyvalue: tn.cal, bottle: tn.wine,
      schoolnight: dow <= 4 ? tn.n : 0, mondays: dow === 1 ? tn.n : 0,
      // Clock windows count only while the window is still open on the phone's clock.
      early: nowHour >= 6 && nowHour < 12 ? morning.get(key(today)) : 0,
      happyhour: nowHour < 19 ? happy.get(clockToday) : 0,
      daydrinker: nowHour < 17 ? afternoon.get(clockToday) : 0,
      brunch: nowHour < 14 ? brunch.get(clockToday) : 0,
      frat: tw.beer, winemom: tw.wine, hattrick: hatTrickLive, roundrobin: tw.types?.size, fifth: tw.liquor,
      rack: tw.n, hands40: tw.n, saratoga: tw.n, ruth: tw.n, bonds: tw.n, kobe: tw.n, gretzky: tw.n, wilt: tw.n,
      speedrun: dow >= 1 && dow <= 4 ? tw.monThu : 0,
      backtoback: lastWeek?.over ? 1 : 0,
      diary: noted, keg: yearBeers, habit: habitRun,
      // Cruise Control: the run of finished weeks within the limit, still alive if this week is too so far.
      cruise: limit > 0 && (tw.n || 0) <= limit ? cruiseRun : 0,
      // Streaks count only while they're still going.
      dryrun: lastNight && lastNight.date < today ? differenceInCalendarDays(lastCompleteDay, lastNight.date) : 0,
      // Broken if tonight already has 2+ drinks.
      metronome: done.length && differenceInCalendarDays(lastCompleteDay, done[done.length - 1].date) === 0 && !(tn.n >= 2) ? single : 0,
      crescendo: lastNight && differenceInCalendarDays(today, lastNight.date) <= 1 ? Math.min(climb, 4) : 0,
      scaries: sundays.length && differenceInCalendarDays(today, sundays[sundays.length - 1].date) <= 7 ? sundayRun : 0,
      fullweekend: weekendSoFar([5, 6, 0]), longweekend: weekendSoFar([4, 5, 6, 0]),
    })
    const tens = ['beer', 'wine', 'cocktail', 'shot'].filter(t => tw[t] >= 10).length
    live.dd2 = live.dd3 = live.dd4 = tens
  }
  const progressOf = id => goals[id] && {
    value: Math.min(best[id] || 0, goals[id][0]), goal: goals[id][0], unit: goals[id][1],
    now: Math.min(live[id] || 0, goals[id][0]),
  }

  return {
    year,
    tracks: TRACKS.map(t => {
      const level = levelOf(values[t.id], t.levels)
      return { ...t, value: values[t.id], level, caption: level ? t.levels[level - 1][1] : null, next: t.levels[level]?.[0] ?? null }
    }),
    badges: BADGES.map(b => ({ ...b, earned: earned[b.id] || null, unknown: b.needsAccount && !kingWeeks, progress: b.secret ? null : progressOf(b.id) || null })),
  }
}

// Live progress, 0 to 1: tonight, this week, a streak still going, or a year total.
export const nowOf = b => (!b.earned && !b.secret && b.progress?.goal ? b.progress.now / b.progress.goal : 0)
// Badges that measure the same thing (30 / 40 / 50 drinks in a week) only count their next rung.
const nextRung = (b, list) => !list.some(o => o !== b && !o.earned && o.progress?.unit === b.progress?.unit && o.progress.goal < b.progress.goal)
// One rule for the yellow tiles and the Almost there row: live and at least a quarter done.
export const ALMOST_AT = 0.25
// Always live (year totals, the current same-drink run), so they only count near the finish line.
const SLOW = new Set(['diary', 'keg', 'habit'])
export const SLOW_AT = 0.8
const live = (b, list, at) => nowOf(b) >= (SLOW.has(b.id) ? Math.max(at, SLOW_AT) : at) && nowOf(b) < 1 && nextRung(b, list)
export const isInProgress = (b, list) => live(b, list, ALMOST_AT)
// The Almost there row: the 3 in-progress badges closest to done, ties going to the easier one.
export const almostThere = list => list.filter(b => isInProgress(b, list)).sort((a, b) => nowOf(b) - nowOf(a)).slice(0, 3)

// Years before the current one that have any drinks, newest first.
// 2026 was the preseason: badges worked, but the friend group only joined in December, so it never
// goes on the trophy shelf. Seasons that count start here.
export const FIRST_SEASON = 2027

export function pastYears(drinks, now = new Date()) {
  const thisYear = effectiveDay(now).getFullYear()
  return [...new Set(drinks.map(d => effectiveDay(d).getFullYear()))].filter(y => y < thisYear && y >= FIRST_SEASON).sort((a, b) => b - a)
}

// What logging one drink unlocks: badges earned and track levels reached that weren't there before.
// Checks the year the drink counts toward (6am rule).
export function newUnlocks(drinks, drink, { limit, now = new Date() } = {}) {
  const years = [effectiveDay(drink).getFullYear()]
  const after = [...drinks, drink]
  const out = []
  for (const year of years) {
    const a = badgesForYear(drinks, year, { limit, now }), b = badgesForYear(after, year, { limit, now })
    b.badges.forEach((x, i) => { if (x.earned && !a.badges[i].earned && !out.some(o => o.id === x.id)) out.push({ id: x.id, emoji: x.emoji, title: x.name, how: x.how, caption: x.caption }) })
    b.tracks.forEach((t, i) => {
      if (t.level > a.tracks[i].level && !out.some(o => o.id === t.id)) out.push({ id: t.id, level: t.level, emoji: t.emoji, title: `${t.name} lvl ${t.level}`, how: `${t.levels[t.level - 1][0]} ${t.unit}`, caption: t.caption })
    })
  }
  return out
}
