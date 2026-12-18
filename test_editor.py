from playwright.sync_api import sync_playwright
from pathlib import Path
pw=sync_playwright().start()
br=pw.chromium.launch()
p=br.new_page(viewport={"width":1440,"height":960})
errors=[]
p.on('pageerror',lambda e:errors.append(str(e)))
p.on('console',lambda m:print(m.text[:200]) if m.type in ["warning","error"] else None)
p.set_default_timeout(8000)
p.goto(Path("Subdeck.html").resolve().as_uri())
def click(act):p.locator('[data-act="'+act+'"]').first.click()

def node(act):p.locator('[data-node="'+act+'"]').first.click()
def submit():
 p.locator("dialog .foot button:last-child").click()
 assert not p.locator('#error').inner_text(),p.locator('#error').inner_text()
def fill(n,v):p.locator('dialog [name="'+n+'"]').fill(v)
def choose(n,v):p.locator('dialog [name="'+n+'"]').select_option(v)
def yaml():return p.locator('#node-yaml').input_value()
click('yaml')
fixture = """proxies:
  - {name: HK, type: direct}
proxy-groups:
  - {name: A, type: select, proxies: [HK, DIRECT]}
  - {name: B, type: select, proxies: [HK]}
rules: ['MATCH,HK']
"""
p.locator('#source').fill(fixture)
click('visual');click('remove:0')
assert '删除 1 条指向该节点的规则' in p.locator('dialog').inner_text()
click('close');click('yaml')
assert p.locator('#source').input_value()==fixture
p.locator('#source').fill(fixture)
click('visual');click('remove:0')
assert '2 个策略组' in p.locator('dialog').inner_text() and '空组' in p.locator('dialog').inner_text()
click('close');click('remove:0');submit();click('yaml')
assert 'HK' not in p.locator('#source').input_value()
p.reload()
click('new');fill('name','test');submit()
click('add')
allTypes=p.locator('.tile').evaluate_all('(els)=>els.map(e=>e.dataset.node.split(":")[1])')
assert len(allTypes)==27
for i,t in enumerate(allTypes):
 if i:click('add')
 node('choose:'+t)
 for el in p.locator('.nodefield input').all():
  key=el.get_attribute('name')
  if key=='name':el.fill('Node-'+t)
  elif key=='server':el.fill('node.example.com')
  elif key in ['uuid','key','network-name','network','username','public-key','private-key','psk','password','target-rematch-name','ip','auth-str']:
   el.fill('00000000-0000-4000-8000-000000000000' if key=='uuid' else 'example')
 if t=='smp3':
  p.locator('#leg0').select_option('Node-vless');p.locator('#leg1').select_option('Node-vmess')
  p.locator('#mbps0').fill('60');p.locator('#mbps1').fill('70')
  choose('leg1-fallback','Node-trojan')
  node('legAdd');node('legDel:2')
 for a in ['tab:1','tab:2','tab:3']:
  if p.locator('[data-node="'+a+'"]').count():node(a)
  if a=='tab:1' and t=='vless':
   choose('network','ws');fill('ws-opts.path','/test');fill('reality-opts.public-key','testkey');fill('reality-opts.short-id','0001')
  if a=='tab:2' and t=='vless':
   choose('smux.enabled','true');fill('smux.max-connections','2')
 print(t,flush=True)
 if t=='vless':assert '/test' in yaml() and '0001' in yaml() and 'max-connections: 2' in yaml(),yaml()
 assert 'Node-'+t in yaml()
 node('tab:0');submit()
 assert not p.locator('dialog[open]').count()
click('save');submit()
click('prev');click('prev');click('edit:0');fill('name','renamed');submit()
click('edit:8');node('tab:3');assert 'leg1-fallback: Node-trojan' in yaml() and 'proxy: renamed' in yaml(),yaml()
click('close')
click('duplicate:0');submit()
click('importNode')
p.locator('#uri').fill('vless://00000000-0000-4000-8000-000000000001@example.org:443?type=ws&security=reality&pbk=test&sid=0001&path=%2Fproxy#Foo')
submit();node('tab:3');assert '/proxy' in yaml();submit()
click('importNode');p.locator('#uri').fill('name: custom\ntype: test\nnew-field:\n  - extra: kept # preserve')
submit();fill('name','new-name');node('tab:3');assert 'kept # preserve' in yaml();submit()
click('save');submit();p.reload();click('open:2')
click('yaml');s=p.locator('#source').input_value()
assert 'kept # preserve' in s and 'new-name' in s and 'Foo' in s
click('security')
p.locator('dialog [name=enabled]').uncheck()
fill('allow','192.0.2.1\n2001:db8::/32')
submit()
assert p.locator('.access-btn').inner_text()=='已暂停'
assert p.locator('#source').input_value()==s
p.set_viewport_size({'width':375,'height':812})
click('security')
assert not p.locator('dialog [name=enabled]').is_checked()
assert p.locator('dialog [name=allow]').input_value().endswith('/32')
assert p.locator('dialog .body').evaluate('(el)=>el.scrollWidth<=el.clientWidth')
p.locator('dialog summary').click()
p.locator('.access-log').get_by_text('暂无访问记录').wait_for()
click('rotate-link')
p.locator('dialog input[required]').check()
submit()
assert not p.locator('dialog[open]').count()
order_fixture = """proxies:
  - {name: HK, type: direct}
proxy-groups:
  - name: Group
    type: select
    proxies:
      - HK # keep node comment
      - DIRECT
      - REJECT
rules: ['MATCH,Group']
"""
p=br.new_page(viewport={"width":1280,"height":900})
p.set_default_timeout(5000)
p.on('pageerror',lambda e:errors.append(str(e)))
p.goto(Path('Subdeck.html').resolve().as_uri())
click('yaml');p.locator('#source').fill(order_fixture)
click('visual');click('section:1');click('edit:0')
def members():return p.locator('.member-editor li strong').all_text_contents()
def move_member(i,a):p.locator('.member-editor li').nth(i).locator('[data-move="'+a+'"]').click()
assert members()==['HK','DIRECT','REJECT']
assert p.locator('[data-move=up]').first.is_disabled()
assert p.locator('[data-move=down]').last.is_disabled()
move_member(0,'down');assert members()==['DIRECT','HK','REJECT']
click('close');click('edit:0')
assert members()==['HK','DIRECT','REJECT']
p.locator('.grip').first.drag_to(p.locator('.member-editor li').last)
assert members()==['DIRECT','REJECT','HK'],members()
submit();click('yaml')
text=p.locator('#source').input_value()
assert text.index('- DIRECT')<text.index('- REJECT')<text.index('- HK # keep node comment')
click('save');submit();p.reload();click('section:1');click('edit:0')
assert members()==['DIRECT','REJECT','HK']
p.set_viewport_size({'width':375,'height':812})
move_member(2,'up');move_member(0,'remove')
p.locator('.member-editor input').fill('direct')
p.locator('.members button').click()
assert members()==['HK','REJECT','DIRECT']
assert p.locator('dialog .body').evaluate('(el)=>el.scrollWidth<=el.clientWidth')
click('close');click('add')
for name in ('HK','DIRECT'):
 p.locator('.members button').filter(has_text=name).first.click()
move_member(1,'up');choose('type','fallback')
assert members()==['DIRECT','HK']
fill('v0','Ordered');submit()
click('edit:1');assert members()==['DIRECT','HK']
click('close')
click('mobile');click('batch')
p.get_by_role('checkbox', name='socks.yml').check()
submit()
fill('nodes','- {name: Batch A, type: direct}\n- {name: Batch B, type: direct}')
p.locator('[name=group-0]').nth(0).check()
p.locator('[name=group-0]').nth(1).check()
p.locator('[name=group-1]').nth(0).check()
submit()
assert '预览批量变更' in p.locator('dialog').inner_text()
assert p.locator('.batch-result').count()==2
submit()
click('mobile');click('open:1');click('yaml')
assert 'Batch A' in p.locator('#source').input_value()
click('mobile');click('open:0');click('section:1');click('batchGroups')
choose('operation','remove')
for name in ('Batch A','Batch B'):
 p.get_by_role('checkbox',name=name,exact=True).check()
p.locator('[name=group-0]').nth(0).check()
p.locator('[name=group-0]').nth(1).check()
assert p.locator('dialog .body').evaluate('(el)=>el.scrollWidth<=el.clientWidth')
submit()
assert p.locator('.batch-result').get_by_text('移除 Batch A、Batch B',exact=False).count()==2
submit()
click('mobile');click('batchPublish');submit()
p.reload();click('section:1')
for index in (0,1):
 click('edit:'+str(index))
 assert {'Batch A','Batch B'}.isdisjoint(members())
 click('close')
click('yaml')
assert 'name: Batch A' in p.locator('#source').input_value()
click('mobile');click('open:1');click('section:1');click('edit:0')
assert members()[-2:]==['Batch A','Batch B']
print('OK')
assert not errors,errors
br.close()
pw.stop()
