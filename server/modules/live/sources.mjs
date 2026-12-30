// Rank the passages already collected for this course. Do not send live
// speech, questions or learning history to a search service. The UI shows
// exactly these excerpts, not links guessed by the model.
const stop = new Set("and are but can could does for from have how just lesson more need one other our please should show source sources that the their them then there these this was what when where which who why will with would you your".split(" "));
const words = text => [...new Set(text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu))].filter(t=>!stop.has(t));

export function liveSources(store, courseId, input, topic) {
  const query = words(input.message.slice(0,480)).slice(0,12);
  const terms = new Map(words(topic).slice(0,16).map(word=>[word,1]));
  for (const word of query) terms.set(word,3);
  if (!terms.size) return [];
  const score = text => words(text).reduce((sum,t)=>sum+(terms.get(t) ?? 0),0);
  const candidates = [];
  for (const ref of store.builds.references(courseId)) {
    // Older plans can have just a catalogue description. Keep those links
    // on the map rather than presenting them as inspected page passages.
    if (!ref.passages?.length && !ref.supplied && !ref.discovery) continue;
    if (!URL.canParse(ref.url)) continue;
    const url = new URL(ref.url);
    if (url.protocol !== "https:" || url.username || url.password) continue;
    const excerpts = ref.passages?.length ? ref.passages.map(p => p.text) : [ref.excerpt];
    const best = excerpts.map(text => {
      const excerpt = text.slice(0,360);
      return { excerpt, weight:score(excerpt) };
    }).sort((a,b)=>b.weight-a.weight)[0];
    if (best.weight) candidates.push({
      rank:best.weight+score(ref.title)+(ref.supplied ? 1 : 0),
      source:{title:ref.title,url:ref.url,excerpt:best.excerpt},
    });
  }
  for (const file of store.sources.search(courseId,[...terms.keys()].reverse().join(" "),2)) {
    const excerpt = file.excerpt.slice(0,360);
    const weight = score(excerpt);
    if (weight) candidates.push({rank:weight+score(file.name)+1,
      source:{title:file.name,sourceId:file.id,page:file.page,part:file.part,excerpt}});
  }
  return candidates.sort((a,b)=>b.rank-a.rank).slice(0,2).map(item=>item.source);
}
