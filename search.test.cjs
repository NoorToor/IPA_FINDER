const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.existsSync(__dirname+'/index.html') ? fs.readFileSync(__dirname+'/index.html','utf8') : '';
const source = html.match(/<script id="engine">([\s\S]+?)<\/script>/)?.[1] || '';
const engine = {URLSearchParams, URL, fetch, AbortSignal};
vm.runInNewContext(source,engine);
const repo = 'utmapp/UTM';
const page = `https://github.com/${repo}/releases/tag/v1`;
const asset = name => ({name,state:'uploaded',size:120, browser_download_url:`https://github.com/${repo}/releases/download/v1/${name}`});
const release = (...names) => ({html_url:page,tag_name:'v1',published_at:'2025-01-01',assets:names.map(asset)});
test('an app name with spaces and extension resolves to an uploaded IPA from its project',async()=>{
  assert.equal(typeof engine.findIPAs,'function');
  const result=await engine.findIPAs('  uTm.ipa  ', async url=>{
    assert.ok(url.startsWith('https://api.github.com/repos/utmapp/UTM/releases?'));
    return Response.json([release('UTM.zip'),release('UTM.ipa','UTM.ipa.txt','UTM-visionOS.ipa')]);
  });
  assert.deepEqual(Array.from(result.files,f=>f.name),['UTM.ipa']);
  assert.equal(result.files[0].page,page);
});
test('a name outside the shortcuts discovers repositories and checks the actual file names',async()=>{
  const result=await engine.findIPAs('Example App',async url=>{
    const u=new URL(url);
    if(u.pathname==='/search/repositories') {
      assert.match(u.searchParams.get('q'),/exampleapp/i);
      return Response.json({items:[{full_name:'studio/ExampleApp'}]});
    }
    assert.equal(u.pathname,'/repos/studio/ExampleApp/releases');
    const row=release('Other.ipa','Example-App.IPA');
    return Response.json(JSON.parse(JSON.stringify([row]).replaceAll(repo,'studio/ExampleApp')));
  });
  assert.deepEqual(Array.from(result.files,f=>f.name),['Example-App.IPA']);
});
test('a repository ending in .ipa keeps its exact name',async()=>{
  const paths=[];
  await engine.findIPAs('studio/example.ipa',async url=>{
    paths.push(new URL(url).pathname);
    return Response.json([]);
  });
  assert.deepEqual(paths,['/repos/studio/example.ipa/releases']);
});
test('rate limits are not reported as zero matches',async()=>{
  await assert.rejects(engine.findIPAs('Delta',async()=>Response.json({},{status:429})),/limit/i);
});
test('empty queries never contact GitHub',async()=>{
  let calls=0;
  await assert.rejects(engine.findIPAs('  .ipa ',async()=>{calls++;return Response.json({items:[]})}),/app name/i);
  assert.equal(calls,0);
});
test('an exact repo bypasses discovery and excludes drafts, prereleases and off-site assets',async()=>{
  const result=await engine.findIPAs(repo,async url=>{
    assert.equal(new URL(url).pathname,'/repos/utmapp/UTM/releases');
    const bad=release('bad.ipa');bad.assets[0].browser_download_url='https://example.org/bad.ipa';
    return Response.json([{...release('private.ipa'),draft:true},{...release('beta.ipa'),prerelease:true},bad,release('UTM.ipa')]);
  });
  assert.deepEqual(Array.from(result.files,f=>f.name),['UTM.ipa']);
});
test('the search form has an accessible input, submit action and live feedback',()=>{
  assert.ok(/<form/.test(html) && /type="search"/.test(html) && /type="submit"/.test(html) && /role="status"/.test(html));
});
test('each folder opens a real project shortcut with a unique repository',()=>{
  const shortcuts=Array.from(html.matchAll(/data-project="([^"]+)"/g),m=>m[1]);
  const destinations=shortcuts.map(label=>vm.runInNewContext(`projects.get(key(${JSON.stringify(label)}))`,engine));
  assert.ok(destinations.length>0 && destinations.every(Boolean));
  assert.equal(new Set(destinations).size,destinations.length);
  assert.equal(destinations.length,vm.runInNewContext('new Set(projects.values()).size',engine));
});
