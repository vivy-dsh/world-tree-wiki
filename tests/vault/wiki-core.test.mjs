import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import fswin from 'fswin'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { openWiki } from '../../src/vault/wiki/index.mjs'

function fixture(t) {
  const home = fs.mkdtempSync(join(tmpdir(), 'memtle-wiki-'))
  const root = join(home, 'vault')
  fs.mkdirSync(root)
  const options = { home, root, vaultId: 'notes', binding: { subject: 'user', workspace: 'local' } }
  const open = (extra = {}) => {
    const wiki = openWiki({ ...options, ...extra })
    t.after(() => wiki.close())
    return wiki
  }
  const put = (name, value) => fs.writeFileSync(join(root, name), value)
  const get = name => fs.readFileSync(join(root, name), 'utf8')
  return { home, root, open, put, get }
}

test('shared Markdown: source addresses, link resolution, same-mtime external edits, tombstones', t => {
  const {open, put, get, root} = fixture(t)
  const text = '\ufeff---\r\nid: project\r\ncustom: 🧪\r\n---\r\n# MEMTLE\r\n## 决策\r\n查阅 [[论文#结论]]。\r\n'
  put('项目.md', text)
  put('论文.md', '# 论文\n## 结论\n双链有效。')
  const w = open()
  assert(w.boundTo(w.binding))
  assert.equal(w.list().pages.length, 2)
  const {hits} = w.search({query:'双链'})
  const doc = w.read({ref:hits[0].ref})
  assert.match(doc.text, /双链有效/)
  assert.equal(doc.backlinks.length, 1)
  assert.equal(w.read({path:'项目.md',full:true}).text, text)
  assert.equal(get('项目.md'), text)
  assert.throws(() => w.create({path:'a.md',body:'x'}), {code:'forbidden'})
  const file = join(root, '论文.md')
  const stat = fs.statSync(file)
  put('论文.md', '# 论文\n## 结论\n新词有效。')
  fs.utimesSync(file, stat.atime, stat.mtime)
  assert.throws(() => w.read({ref:hits[0].ref}), {code:'stale_ref'})
  assert.equal(w.search({query:'双链'}).hits.length,0)
  const found = w.search({query:'新词'})
  w.sync({full:true})
  assert.deepEqual(w.search({query:'新词'}),found)
  fs.renameSync(file,join(root,'文献.md'))
  assert.equal(w.read({path:'项目.md'}).links[0].ref,undefined)
  assert.throws(() => w.read({ref:hits[0].ref}))
})

test('private scope, untrusted paths, expired grant, missing drive, pagination bound to version', t => {
  const {home, root, open, put} = fixture(t)
  let ok = true
  const w = open({guard:()=>{if (!ok) throw Error('expired')}})
  const value = '# 长文\n' + '👩🏽‍💻'.repeat(2000)
  put('book.md', value)
  put('blocked.md', 'password: not-a-real-password')
  fs.writeFileSync(join(home,'other.md'),'别处')
  fs.linkSync(join(home,'other.md'),join(root,'hard.md'))
  fs.symlinkSync(home,join(root,'outside'),'junction')
  assert.deepEqual(w.list().pages.map(p=>p.path), ['book.md'])
  for (const path of ['blocked.md','../other.md','outside/other.md','hard.md','CON.md','x.md:stream','C:\\other.md']) {
    assert.throws(()=>w.read({path}))
  }
  let p=w.read({path:'book.md'})
  const { ref,next }=p
  assert.ok(next)
  let out=p.text
  while(p.next) {
    p=w.read({ref,cursor:p.next})
    assert.ok(p.text.isWellFormed())
    out+=p.text
  }
  assert.equal(out,value)
  put('book.md',value+'x')
  assert.throws(()=>w.read({path:'book.md',cursor:next}))
  ok=false
  assert.throws(()=>w.search({query:'长文'}))
  ok=true
  fs.renameSync(root,join(home,'unmounted'))
  assert.throws(()=>w.search({query:'长文'}))
  w.close()
  assert.throws(()=>w.read({ref}))
})

test('human and agent share originals, retries are idempotent and rollback preserves later edits', t => {
  const {open,put,get}=fixture(t)
  const w=open({writable:true})
  const before='\ufeff---\r\ncustom: keep\r\n---\r\n# 测试\r\n## 决策\r\n旧。\r\n### 细节\r\n实验数据。\r\n'
  put('测试.md',before)
  const doc=w.read({path:'测试.md'})
  const ref=doc.sections.find(s=>s.title==='决策').ref
  const req={ref,op:'replace_body',text:'新决定。',actor:'agent',operationId:'op-replace-decision-01',reason:'确认范围'}
  assert.throws(()=>w.update({...req,text:'## 错位\n'}))
  assert.throws(()=>w.update({...req,text:'新决定。\n### 细节\n<div>'}),{code:'structure_changed'})
  const result=w.update(req)
  assert.equal(get('测试.md'),before.replace('旧。','新决定。'))
  assert.equal(w.update(req).operationId,result.operationId)
  assert.throws(()=>w.update({...req,text:'另一结论。'}))
  assert.throws(()=>w.update({...req,operationId:'op-different-check-02'}))
  const edited=get('测试.md').replace('实验数据。','人的实验数据。')
  put('测试.md',edited)
  const replayed=w.update(req)
  assert.equal(replayed.versionChanged,true)
  assert.equal(replayed.ref,undefined)
  assert.equal(w.history({}).items.length,1)
  const id={operationId:result.operationId}
  assert.equal(w.diff(id).current,edited)
  w.revert(id)
  assert.equal(get('测试.md'),before.replace('实验数据。','人的实验数据。'))
  const saved=w.save({ref:w.read({path:'测试.md'}).ref,text:edited})
  assert.equal(saved.status,'committed')
  const created=w.create({path:'研究/计划.md',title:'计划',body:'正文'})
  assert.match(w.read({ref:created.ref}).text,/正文/)
  assert.throws(()=>w.create({path:created.path,title:'计划',body:'same'}))
  w.close()
  const fresh=open({writable:true})
  assert.ok(fresh.history({}).items.length>=3)
  assert.equal(fresh.revert({operationId:created.operationId}).removed,true)
  assert.throws(()=>fresh.read({path:created.path}))
})

test('hidden Windows attributes take effect before search, link resolution and editing', {skip:process.platform!=='win32'}, t => {
  const {root, put, open} = fixture(t)
  const w = open({writable:true})
  put('甲.md','# 甲\n[[乙]]')
  put('乙.md','# 隐藏文件')
  fs.mkdirSync(join(root,'草稿'))
  put('草稿/草稿.md','# 隐藏目录')
  const ref = w.read({path:'乙.md'}).ref
  for (const name of ['乙.md','草稿']) assert.ok(fswin.setAttributesSync(join(root,name),{IS_HIDDEN:true}))
  assert.equal(w.list().pages.length,1)
  assert.equal(w.search({query:'隐藏'}).hits.length,0)
  assert.equal(w.read({path:'甲.md'}).links[0].ref,undefined)
  assert.throws(()=>w.save({ref,text:'new'}))
})

test('only a corrupt derived index is quarantined, history and original bytes survive', t => {
  const {home,open,get}=fixture(t)
  const wiki=open({writable:true})
  const body='\ufeff---\r\ncustom: preserved # comment\r\n---\r\n正文。'
  const saved=wiki.create({path:'new.md',title:'标题',body})
  const original=get('new.md')
  assert.match(original,/^\ufeff---\r\nid: [a-f0-9-]+\r\ncustom: preserved # comment\r\n---\r\n# 标题\r\n\r\n正文。$/)
  wiki.close()
  const dir=join(home,'wiki',fs.readdirSync(join(home,'wiki'))[0])
  assert.throws(()=>open({root:dir}),{code:'forbidden'})
  fs.writeFileSync(join(dir,'index.sqlite'),'synthetic damage')
  const next=open({writable:true})
  assert.equal(next.read({ref:saved.ref,full:true}).text,original)
  assert.equal(next.history().items[0].operationId,saved.operationId)
  const damaged = fs.readdirSync(dir).find(name=>name.startsWith('damaged-'))
  assert.equal(fs.readFileSync(join(dir,damaged,'index.sqlite'),'utf8'),'synthetic damage')
})
