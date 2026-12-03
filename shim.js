/* Read-only static replacement for the Supabase REST API used by the site. */
(function(){
  var BASE='https://qpnbdoprbqpsisrqoxva.supabase.co';
  var realFetch=window.fetch.bind(window);
  var cache={};
  function load(p){ if(!cache[p]) cache[p]=realFetch('/data/'+p).then(function(r){ if(!r.ok) return []; return r.json(); }).catch(function(){return [];}); return cache[p]; }
  var FK={church_fathers:'church_father_id',source_works:'source_work_id',bible_books:'book_id'};
  function splitTop(s){ var out=[],d=0,cur=''; for(var i=0;i<s.length;i++){var ch=s[i]; if(ch==='(')d++; if(ch===')')d--; if(ch===','&&d===0){out.push(cur.trim());cur='';} else cur+=ch;} if(cur.trim())out.push(cur.trim()); return out; }
  function val(v){ if(v==='null')return null; if(v==='true')return true; if(v==='false')return false; return v; }
  function cmp(a,b){ if(a==null&&b==null)return 0; if(a==null)return 1; if(b==null)return -1; var na=Number(a),nb=Number(b); if(!isNaN(na)&&!isNaN(nb)&&typeof a!=='string')return na-nb; return a<b?-1:a>b?1:0; }
  function like(v,pat){ if(v==null)return false; var re=new RegExp('^'+pat.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/%/g,'.*')+'$','i'); return re.test(String(v)); }
  function test(row,col,expr){
    var neg=false; if(expr.indexOf('not.')===0){neg=true;expr=expr.slice(4);}
    var i=expr.indexOf('.'), op=expr.slice(0,i), v=expr.slice(i+1), x=row[col], r;
    switch(op){
      case 'eq': r= x!=null && String(x)===String(v); break;
      case 'neq': r= String(x)!==String(v); break;
      case 'gt': r= x!=null && Number(x)>Number(v); break;
      case 'gte': r= x!=null && Number(x)>=Number(v); break;
      case 'lt': r= x!=null && Number(x)<Number(v); break;
      case 'lte': r= x!=null && Number(x)<=Number(v); break;
      case 'is': r= val(v)===null? x==null : x===val(v); break;
      case 'in': r= v.replace(/^\(|\)$/g,'').split(',').map(function(s){return s.replace(/^"|"$/g,'');}).indexOf(String(x))>=0; break;
      case 'ilike': case 'like': r= like(x,v); break;
      default: r=true;
    }
    return neg? !r : r;
  }
  function chap(k){ return Math.floor(k/1e6)%1000; }
  async function rows(table,q){
    if(table==='commentaries'){
      var book=q.get('book_id'); if(!book||book.indexOf('eq.')!==0) return [];
      book=book.slice(3);
      var lo=1,hi=150;
      q.getAll('sort_key_end').forEach(function(e){ if(e.indexOf('gte.')===0) lo=chap(Number(e.slice(4))); });
      q.getAll('sort_key_start').forEach(function(e){ if(e.indexOf('lte.')===0) hi=chap(Number(e.slice(4))); });
      if(!q.has('sort_key_end')&&!q.has('sort_key_start')){ return load('c/'+book+'/index.json'); }
      var parts=[]; for(var c=lo;c<=hi&&c-lo<200;c++) parts.push(load('c/'+book+'/'+c+'.json'));
      var seen={},out=[]; (await Promise.all(parts)).forEach(function(a){ a.forEach(function(r){ if(!seen[r.id]){seen[r.id]=1;out.push(r);} }); });
      return out;
    }
    if(['bible_books','bible_versions','church_fathers','daily_quotes','license_settings','source_works','tk_artiklar','tk_inlagg'].indexOf(table)>=0) return load(table+'.json');
    return [];
  }
  async function embed(table,list,sel){
    var items=splitTop(sel).filter(function(s){return /^[a-z_]+\(/.test(s);});
    for(var k=0;k<items.length;k++){
      var m=items[k].match(/^([a-z_]+)\((.*)\)$/); var t=m[1], fk=FK[t]; if(!fk) continue;
      var data=await load(t+'.json'), map={}; data.forEach(function(r){map[r.id]=r;});
      list.forEach(function(r){ r[t]= r[fk]!=null? (map[r[fk]]||null):null; });
    }
  }
  function json(body,status,extra){ var h={'Content-Type':'application/json'}; for(var k in (extra||{}))h[k]=extra[k]; return new Response(body==null?null:JSON.stringify(body),{status:status||200,headers:h}); }
  window.fetch=async function(input,init){
    var url=typeof input==='string'?input:(input&&input.url)||''; 
    if(url.indexOf(BASE)!==0) return realFetch(input,init);
    var method=((init&&init.method)||(input&&input.method)||'GET').toUpperCase();
    var path=url.slice(BASE.length);
    if(path.indexOf('/functions/v1/fetch-bible-text')===0){
      var fu=new URL(url); var key=encodeURIComponent(fu.searchParams.get('book')||'')+'_'+fu.searchParams.get('chapter');
      try{ var fr=await realFetch('/data/bible/'+key+'.json'); if(fr.ok) return new Response(await fr.text(),{status:200,headers:{'Content-Type':'application/json'}}); }catch(e){}
      return json({verses:[]},200);
    }
    if(path.indexOf('/rest/v1/')!==0){
      if(path.indexOf('/auth/v1/')===0) return json({error:'unavailable',error_description:'Inloggning är inte aktiverad i den här kopian'},400);
      return json({message:'Not available'},404);
    }
    var u=new URL(url), table=u.pathname.replace('/rest/v1/','');
    if(method!=='GET'&&method!=='HEAD') return json({message:'Skrivskyddad kopia'},403);
    var q=u.searchParams, hdr={}; var h=(init&&init.headers)||{}; if(typeof h.forEach==='function'&&!(h instanceof Array)){ h.forEach(function(v,k){hdr[k.toLowerCase()]=v;}); } else { for(var k in h) hdr[k.toLowerCase()]=h[k]; }
    var list=(await rows(table,q)).slice();
    q.forEach(function(v,k){ if(['select','order','limit','offset'].indexOf(k)>=0) return; list=list.filter(function(r){return test(r,k,v);}); });
    var o=q.get('order'); if(o){ var specs=o.split(',').map(function(s){var p=s.split('.');return {c:p[0],d:p[1]==='desc'?-1:1,nf:p.indexOf('nullsfirst')>=0,nl:p.indexOf('nullslast')>=0};});
      list.sort(function(a,b){ for(var i=0;i<specs.length;i++){ var s=specs[i],x=a[s.c],y=b[s.c]; if(x==null||y==null){ if(x==null&&y==null)continue; var nullsFirst=s.nf||(!s.nl&&s.d===-1); return (x==null)===nullsFirst?-1:1; } var c=cmp(x,y)*s.d; if(c)return c; } return 0; }); }
    var total=list.length; var off=Number(q.get('offset')||0), lim=q.get('limit'); if(off) list=list.slice(off); if(lim!=null) list=list.slice(0,Number(lim));
    var sel=q.get('select')||'*'; await embed(table,list,sel);
    var cr={'Content-Range':(total?'0-'+(Math.max(list.length,1)-1):'*')+'/'+total};
    if(method==='HEAD') return new Response(null,{status:200,headers:cr});
    if((hdr['accept']||'').indexOf('vnd.pgrst.object')>=0){ if(list.length!==1) return json({code:'PGRST116',details:'The result contains '+list.length+' rows',hint:null,message:'JSON object requested, multiple (or no) rows returned'},406); return json(list[0],200,cr); }
    return json(list,200,cr);
  };
})();
