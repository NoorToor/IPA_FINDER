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
test('only the UTM SE app filters filenames when a repository also normalizes to utmse',async()=>{
  const request=async url=>{
    const path=new URL(url).pathname;
    const rows=[release('UTM.ipa','UTM-SE.ipa')];
    if(path==='/repos/utm/se/releases')return Response.json(JSON.parse(JSON.stringify(rows).replaceAll(repo,'utm/se')));
    assert.equal(path,'/repos/utmapp/UTM/releases');
    return Response.json(rows);
  };
  const app=await engine.findIPAs('UTM SE',request);
  assert.deepEqual(Array.from(app.files,f=>f.name),['UTM-SE.ipa']);
  const explicit=await engine.findIPAs('utm/se',request);
  assert.deepEqual(Array.from(explicit.files,f=>f.name),['UTM.ipa','UTM-SE.ipa']);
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
test('a name search finds an IPA on AltStore even if GitHub is down',async()=>{
  const url='https://cdn.altstore.io/file/altstore/apps/clip/1_2.ipa';
  const result=await engine.searchAll('Clip.ipa',async (src,opts)=>{
    if (new URL(src).hostname==='cdn.altstore.io' && opts.credentials==='omit') return Response.json({apps:[{name:'Clip',versions:[{version:'1.2',size:800,date:'2025-01-01',downloadURL:url}]}]});
    throw Error('offline');
  },undefined,true);
  assert.deepEqual(Array.from(result.files,x=>x.url),[url]);
  assert.ok(result.failed.includes('GitHub'));
});
test('public web and archive matches stay separate from downloads',async()=>{
  const seen=[];
  const result=await engine.searchAll('Example App.ipa',async url=>{
    const u=new URL(url);seen.push(u.hostname);
    if(u.hostname==='api.mwmbl.org') {
      assert.match(u.searchParams.get('q'),/Example App ipa/i);
      const page={title:'Example App for iOS',url:'https://studio.example.com/ios'};
      return Response.json({results:[page,page,{...page,url:'javascript:alert(1)'},{...page,url:'https://localhost/a'},
        {...page,url:'https://127.1/'},{...page,url:'https://github.com@host.example.com/'},
        {...page,url:'https://other.example.com/other.ipa'},{title:'Other app for iOS',url:'https://unrelated.example.com/'}]});
    }
    if(u.hostname==='archive.org') {
      assert.match(u.searchParams.get('q'),/iOS App Store Package/);
      return Response.json({response:{docs:[{identifier:'Ex-1',title:'Example App 1'},{identifier:'..',title:'Example App'}]}});
    }
    return Response.json({items:[],apps:[]});
  },undefined,true);
  assert.equal(result.files.length,0);
  assert.deepEqual(Array.from(result.pages,p=>p.url).sort(),['https://archive.org/details/Ex-1','https://studio.example.com/ios']);
  assert.equal(seen.length,6);
  assert.equal(result.failed.length,0);
});
test('explicit repositories do not send queries to other providers',async()=>{
  const urls=[];
  await engine.searchAll('studio/example.ipa',async url=>{urls.push(new URL(url).hostname);return Response.json([])},undefined,true);
  assert.deepEqual(urls,['api.github.com']);
  await assert.rejects(engine.searchAll('  ',async()=>urls.push('unexpected')),/app name/);
  assert.equal(urls.length,1);
});
test('catalog paths reject dot segments and encoded separators but keep valid release tags',async()=>{
  const utm=tag=>`https://github.com/utmapp/UTM/releases/download/${tag}/UTM-SE.ipa`;
  const provenance=tag=>`https://github.com/Provenance-Emu/Provenance/releases/download/${tag}/Provenance.ipa`;
  const valid=[utm('v4.6.0'),provenance('3.0.0%2B42')];
  const urls=[utm('.'),utm('..'),...['%2e','.%2E','%2e%2E','v1%2fsub','v1%5Csub','%252e%252e','%zz'].map(provenance),...valid];
  const result=await engine.searchAll('UTM',async url=>{
    if(url.startsWith('https://api.github.com/'))return Response.json([]);
    return Response.json({apps:urls.map(downloadURL=>({name:'UTM',versions:[{downloadURL,size:20,version:'1.2'}]})),results:[],response:{docs:[]}});
  },undefined,true);
  assert.deepEqual(Array.from(result.files,f=>f.url),valid);
});
test('catalogs cannot add arbitrary URLs or duplicate a GitHub file',async()=>{
  const urls=[asset('UTM.ipa').browser_download_url,'https://evil.example.com/UTM.ipa','https://github.com/utmapp/UTM/releases/download/x/UTM.ipa.exe'];
  const result=await engine.searchAll('UTM',async url=>{
    if(url.startsWith('https://api.github.com/'))return Response.json([release('UTM.ipa')]);
    return Response.json({apps:urls.map(downloadURL=>({name:'UTM',versions:[{downloadURL,size:20,version:'1.2'}]}))});
  },undefined,true);
  assert.deepEqual(Array.from(result.files,f=>f.url),[urls[0]]);
  assert.equal(result.files[0].page,page);
});
test('suspected secrets never reach providers, errors, or progress callbacks',async()=>{
  const sample='xY7z'.repeat(7);
  const values=['ghp_'+sample,'github_pat_'+sample,'sk-proj-'+sample,'sk-lf-'+sample,
    'fc-'+sample,'AIza'+sample,'AKIA'+'Q'.repeat(16),'owner/gho_'+sample,
    'Delta '+ 'a'.repeat(64),'Bearer '+sample,'api_key='+sample,'password:demo',
    '-----BEGIN PRIVATE KEY-----','somebody'+'@example.org','user:pass@example.org',
    'eyJ'+sample+'.'+sample+'.'+sample,'Delta\n'+sample, 'key\u200b'+sample,
    'FAKEKEYONLY'+'0123456789','sk-'+'z'.repeat(110),'+1 (202) 555-0100',
    'https://example.org/?token='+sample,'hunter'+'12!Example','plain'+'x'.repeat(35)];
  let calls=0;
  const request=async()=>{calls++;return Response.json({items:[],apps:[],results:[],response:{docs:[]}})};
  for (const text of values) {
    for (const search of [engine.findIPAs,engine.searchAll]) {
      await assert.rejects(search(text,request,()=>calls++,true),error=>
        !error.message.includes(text) && /not sent|app name/i.test(error.message));
    }
  }
  assert.equal(calls,0);
});
test('short credentials, grouped keys and personal identifiers stay local in both modes',async()=>{
  const inputs=['Password'+123, 'pAssw0rd', 'demo/Password'+123, 'ssh-rsa example',
    'id_rsa', 'access token demo', 'passphrase demo', 'clientSecret demo',
    '192.0.2.1', '123-45-6789', '555-0100', 'abcD1234-'.repeat(3)+'xyz',
    'ghp'+'_'+'test', 'sk-'+'demo', 'aB3x'.repeat(3), 'ABCD '.repeat(8)];
  let requests=0;
  const offline=async()=>{requests++;return Response.json({items:[],apps:[]})};
  for (const input of inputs) for (const web of [false,true]) {
    await assert.rejects(engine.searchAll(input,offline,undefined,web),/not sent/i);
  }
  assert.equal(requests,0);
});
test('ordinary app names and repositories still pass privacy screening',()=>{
  for (const name of ['UTM SE','LiveContainer','1Password','iOS 17','Example App 2','PPSSPP',
    'studio/example.ipa','Provenance-Emu/Provenance','Delta Emulator','My-Task-Manager','Grand Theft Auto Vice City','音乐']) {
    assert.equal(engine.parseQuery(name).name,name);
  }
});
test('GitHub only by default; all requests omit credentials, caching and referrers',async()=>{
  const calls=[];
  const request=async (url,opts)=>{
    calls.push([new URL(url).host,opts]);
    return Response.json(url.includes('/repos/')?[]:{items:[],apps:[],results:[],response:{docs:[]}});
  };
  await engine.searchAll('Delta',request);
  assert.deepEqual(calls.map(c=>c[0]),['api.github.com']);
  calls.length=0;
  await engine.searchAll('Delta',request,undefined,true);
  assert.equal(calls.length,6);
  for (const [,opts] of calls) {
    assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');
    assert.equal(opts.cache,'no-store');assert.equal(opts.redirect,'error');
    assert.ok(!opts.body && !opts.headers);
  }
});
test('pages and source status are visible outside the download list',()=>{
  assert.ok(html.includes('id="pages"') && html.includes('id="sources"') && html.includes('await searchAll('));
});
