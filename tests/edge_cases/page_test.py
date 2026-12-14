# Page-level tests with Playwright: optimiser per objective / symmetry + edge inputs. Writes page_results.json
import json, time, sys
from playwright.sync_api import sync_playwright
URL = 'file://' + __import__('os').path.abspath('../../index.html') + ''
DEF = dict(L='60', a1min='0', a1max='15', a2min='0', a2max='15', nl='2', fG='1', fQ='1', db='8', dh='0.6', cb='4', ct='0.6', cH='8', gc='25')
configs = []
for sym in (True, False):
    for obj in ('maxgap', 'abs', 'mean', 'minmax'):
        configs.append(dict(tag=f'default sym={sym} obj={obj}', sym=sym, obj=obj, inp={}))
edge = [
    ('L=10', dict(L='10')), ('L=4', dict(L='4')), ('L=1.5', dict(L='1.5')), ('L=300', dict(L='300', a1max='60', a2max='60')),
    ('L=1000', dict(L='1000', a1max='200', a2max='200')), ('lanes 0', dict(nl='0')), ('lanes 10', dict(nl='10')),
    ('factors 0', dict(fG='0', fQ='0')), ('factor negative', dict(fG='-1', fQ='-2')), ('a1min>a1max', dict(a1min='10', a1max='5')),
    ('range beyond L/2', dict(a1max='100', a2max='100')), ('a1min beyond xB', dict(a1min='40', a1max='45')), ('a1min=1e-5', dict(a1min='0.00001', a1max='0.00001')),
    ('column H=0', dict(cH='0')), ('gc empty', dict(gc='')), ('L empty', dict(L='')), ('deck depth 0', dict(dh='0')),
    ('deck width 2 (< lane)', dict(db='2')), ('L negative', dict(L='-60')),
]
for tag, inp in edge: configs.append(dict(tag=tag, sym=True, obj='maxgap', inp=inp))
configs.append(dict(tag='all loads off', sym=True, obj='maxgap', inp={}, off=('gon', 'tson', 'udl')))
configs.append(dict(tag='only tandem', sym=False, obj='maxgap', inp={}, off=('gon', 'udl')))
configs.append(dict(tag='only UDL', sym=False, obj='maxgap', inp={}, off=('gon', 'tson')))
if len(sys.argv) > 1: configs = [c for c in configs if any(a in c['tag'] for a in sys.argv[1:])]
res = []
with sync_playwright() as pw:
    br = pw.chromium.launch()
    for c in configs:
        ctx = br.new_context(viewport={'width': 1300, 'height': 1000}); pg = ctx.new_page(); errs = []
        pg.on('console', lambda m: errs.append(m.type + ': ' + m.text) if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
        pg.goto(URL)
        try: pg.wait_for_function("document.getElementById('status').textContent.startsWith('Done')", timeout=120000)
        except Exception as ex: errs.append('initial optimiser did not finish: ' + pg.text_content('#status'))
        pg.check(f'input[name=obj][value={c["obj"]}]', force=True)
        if pg.is_checked('#sym') != c['sym']: pg.click('#sym')
        for k, v in c['inp'].items():
            if pg.is_enabled('#' + k): pg.fill('#' + k, v)
        for k in c.get('off', ()): pg.uncheck('#' + k)
        pg.wait_for_timeout(200)
        t0 = time.time(); pg.click('#run', force=True)
        status = ''
        try:
            pg.wait_for_function("(()=>{const s=document.getElementById('status').textContent;return !document.getElementById('run').disabled && (s.startsWith('Done')||s.startsWith('No valid')||s.startsWith('Model error'))})()", timeout=180000)
        except Exception: errs.append('TIMEOUT/HANG')
        dt = time.time() - t0
        pg.wait_for_timeout(300)
        status = pg.text_content('#status'); head = pg.text_content('#headline'); bars = pg.inner_text('#bars')
        a1 = pg.input_value('#a1'); a2 = pg.input_value('#a2')
        # toggle deflection and move traffic to both ends
        pg.check('#defl'); pg.wait_for_timeout(100)
        for tx in ('-1.2', '0', '1e9'):
            pg.eval_on_selector('#tx', "(el,v)=>{el.value=v; el.dispatchEvent(new Event('input'))}", tx); pg.wait_for_timeout(120)
        svg = pg.inner_html('#deck'); defl = pg.text_content('#deflsc'); status2 = pg.text_content('#status')
        bad = [w for w in ('NaN', 'Infinity', 'undefined') if w in head + bars + svg + status2]
        r = dict(tag=c['tag'], sym=c['sym'], obj=c['obj'], inp=c['inp'], off=c.get('off'), time=round(dt, 2), status=status, status_after=status2, headline=head,
                 bars=bars.replace('\n', ' | '), a1=float(a1), a2=float(a2), errors=errs[:5], bad_tokens=bad, defl=defl, svg_len=len(svg))
        res.append(r); print(json.dumps(r, ensure_ascii=False)); sys.stdout.flush()
        ctx.close()
    br.close()
json.dump(res, open('page_results%s.json' % ('_' + '_'.join(sys.argv[1:]).replace(' ', '') if len(sys.argv) > 1 else ''), 'w'), indent=1, ensure_ascii=False)
