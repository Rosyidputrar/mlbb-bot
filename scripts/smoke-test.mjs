import { stalk, rankOf } from '../mlbb.mjs';

const target = process.argv[2] || '190512150 (2981)';
console.log(`[smoke] stalking ${target} ...`);
const start = Date.now();
const result = await stalk(target, { timeout: 15000 });
console.log(`[smoke] selesai dalam ${((Date.now() - start) / 1000).toFixed(1)}s`);
console.log('errors:', JSON.stringify(result.errors));

if (result.profile) {
  const p = result.profile;
  console.log('--- PROFILE ---');
  console.log('name        :', p.name);
  console.log('level       :', p.level);
  console.log('rank        :', p.rank?.fullName, `(${p.rankLevel} pts)`);
  console.log('signature   :', p.signature);
  console.log('creditScore :', p.creditScore);
  console.log('heroCount   :', p.heroCount, '| skinCount:', p.skinCount);
  console.log('collection  :', JSON.stringify(p.collection));
  console.log('lastLoginAt :', p.lastLoginAt);
} else {
  console.log('PROFILE: null');
}

if (result.stats) {
  const s = result.stats;
  console.log('--- STATS ---');
  console.log('totalMatches:', s.totalMatches, '| wins:', s.wins, '| winRate:', s.winRate + '%');
  console.log('mvp         :', s.mvp);
  console.log('kills       :', JSON.stringify(s.kills));
  console.log('avg         :', JSON.stringify(s.avg));
  console.log('heroes      :', s.heroes?.length, 'hero');
  console.log('top hero    :', (s.heroes || []).slice(0, 5).map((h) => `${h.heroId}:${h.matches}m/${h.wins}w`).join(', '));
  console.log('matches     :', s.matches?.length, 'match terakhir');
  for (const m of (s.matches || []).slice(0, 3)) {
    const d = m.detail || {};
    console.log(`  battleId=${m.battleId} hero=${d.heroId} KDA=${d.kills}/${d.deaths}/${d.assists} win=${m.winCamp === d.camp}`);
  }
  console.log('byType keys :', Object.keys(s.byType || {}).join(', '));
} else {
  console.log('STATS: null');
}

console.log('rankOf(77)  :', JSON.stringify(rankOf(77)));
