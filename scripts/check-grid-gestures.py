"""Interactive release smoke test. Pipe into the Browser Use CLI 1.x connected
 to an isolated Chrome, e.g. BU_CDP_URL=http://127.0.0.1:9222 browser-use < scripts/check-grid-gestures.py
 MINIGAMES_URL can point to a local static preview. All input is dispatched to the browser;
 JavaScript only locates, scrolls to, measures and inspects the rendered controls.
"""
import json
import os
from pathlib import Path
import time

base = os.environ.get('MINIGAMES_URL', 'https://treeleaves30760.github.io/mini-games/').rstrip('/')


def snapshot(name):
    directory = os.environ.get('MINIGAMES_SCREENSHOTS')
    if directory:
        out = Path(directory)
        out.mkdir(parents=True, exist_ok=True)
        capture_screenshot(str(out / f'{width}-{name}.png'))


def wait(expr):
    for _ in range(100):
        if js(expr):
            return
        time.sleep(.12)
    raise AssertionError(f'Timed out: {expr}')


def element(css, i=0):
    return f'document.querySelectorAll({json.dumps(css)})[{i}]'


def point(expr, scroll=True):
    return js(f'''(() => {{ const e={expr}; if (!e) throw Error('Missing control');
        {'e.scrollIntoView({block:"center",behavior:"instant"});' if scroll else ''}
        const b=e.getBoundingClientRect(); return [b.x+b.width/2,b.y+b.height/2] }})()''')


def tap_xy(xy, double=False):
    x,y = xy
    if touch:
        for _ in range(2 if double else 1):
            cdp('Input.dispatchTouchEvent', type='touchStart', touchPoints=[{'x':x,'y':y}])
            cdp('Input.dispatchTouchEvent', type='touchEnd', touchPoints=[])
    else:
        click_at_xy(x,y)
        if double:
            click_at_xy(x,y,clicks=2)


def button(name):
    target = f'[...document.querySelectorAll("button")].find(e=>e.textContent.trim()==={json.dumps(name)} && e.getBoundingClientRect().height && !e.disabled)'
    tap_xy(point(target))


def tap(css, i=0, double=False):
    tap_xy(point(element(css,i)),double)


def drag(board, cells, start, end):
    point(element(board))
    a,b = point(element(cells,start),False),point(element(cells,end),False)
    if touch:
        cdp('Input.dispatchTouchEvent', type='touchStart', touchPoints=[dict(zip(('x','y'),a))])
        cdp('Input.dispatchTouchEvent', type='touchMove', touchPoints=[dict(zip(('x','y'),b))])
        cdp('Input.dispatchTouchEvent', type='touchEnd', touchPoints=[])
    else:
        cdp('Input.dispatchMouseEvent', type='mousePressed',x=a[0],y=a[1],button='left',buttons=1,clickCount=1)
        cdp('Input.dispatchMouseEvent', type='mouseMoved',x=b[0],y=b[1],buttons=1)
        cdp('Input.dispatchMouseEvent', type='mouseReleased',x=b[0],y=b[1],button='left',clickCount=1)


def open_game(slug, selector):
    goto_url(f'{base}/games/{slug}/?seed=square-qa'); wait_for_load()
    wait(f'!!{element(selector)}')


def measure(css,n):
    wait(f'document.querySelectorAll({json.dumps(css)}).length==={n*n}')
    rects=js(f'[...document.querySelectorAll({json.dumps(css)})].map(e=>{{const b=e.getBoundingClientRect();return [b.width,b.height]}})')
    spans=[d for pair in rects for d in pair]
    assert min(spans)>0 and max(spans)-min(spans)<.1, rects
    assert js('document.documentElement.scrollWidth <= innerWidth + 1')
    return f'{n}×{n}: {min(spans):.2f}–{max(spans):.2f}px'


new_tab('about:blank')
# This runner uses a dedicated Chrome. A background tab can stall waiting for
# Chromium's compositor to acknowledge touch events in mobile emulation.
activate_tab(current_tab())
try:
    cdp('Network.enable'); cdp('Network.setCacheDisabled',cacheDisabled=True)
    for width,height,touch in [(1280,900,False),(320,780,True)]:
        if os.environ.get('MINIGAMES_QA_WIDTH') not in (None, str(width)):
            continue
        cdp('Emulation.setDeviceMetricsOverride',width=width,height=height,deviceScaleFactor=1,mobile=touch)
        cdp('Emulation.setTouchEmulationEnabled',enabled=touch)
        open_game('queens','.square')
        dims=[]
        for n in [8,7,6,5]:
            button(f'{n}×{n}'); dims.append(measure('.square',n))
        q='.square'; piece=lambda i: js(f'{element(q,i)}.querySelector(".piece")?.textContent || ""')
        if not touch:
            tap(q,0); press_key('ArrowRight'); press_key('Enter'); assert piece(1)=='×'
            press_key('Enter'); assert piece(1)=='♛'; button('重玩本題')
        tap(q,2); assert piece(2)=='×'; time.sleep(.65); tap(q,2); assert piece(2)=='♛'
        tap(q,2); assert piece(2)==''; tap(q,2,double=True); assert piece(2)=='♛'
        drag('.atlas',q,0,4); assert [piece(i) for i in range(5)]==['×','×','♛','×','×']
        snapshot('queens-swipe')
        drag('.atlas',q,4,0); assert [piece(i) for i in range(5)]==['','','♛','','']
        button('復原一步'); assert piece(4)=='×'; button('復原一步'); assert piece(4)=='' and piece(2)=='♛'
        button('重玩本題')
        for _ in range(5):
            button('提示一步'); tap('.square.suggested',double=True)
        wait('!!document.querySelector(".readout strong")'); measure(q,5); button('下一題'); assert not js('document.querySelector(".piece")!==null')
        print(f'{width}px Queens: cycle, double tap, swipe preserving queen, undo, hints → win → next;', '; '.join(dims))

        open_game('kuromasu','.view-cell'); k='.view-cell'; dims=[]
        for n in [6,5]:
            button(f'{n}×{n}'); dims.append(measure(k,n))
        drag('.view-grid',k,0,4); assert js('document.querySelectorAll(".view-cell.wall").length')>=2
        button('復原一步'); assert js('document.querySelectorAll(".view-cell.wall").length')==0
        tap('.view-cell.clue'); wait('!!document.querySelector(".ray")'); snapshot('kuromasu-sight')
        for _ in range(26):
            if js('!!document.querySelector(".report strong")'): break
            button('提示一步'); tap('.view-cell.suggested')
        wait('!!document.querySelector(".report strong")'); measure(k,5); button('繼續挑戰 →')
        print(f'{width}px Kuromasu: swipe/undo, inspect clue, hints → win → next;', '; '.join(dims))

        open_game('floor-plan','.plan-cell'); button('精選委託')
        drag('.plan','.plan-cell',0,3); wait('document.querySelector(".progress b").textContent==="4"')
        snapshot('floor-plan-stroke')
        tap('.requirements-trigger'); wait('!!document.querySelector("dialog.inspection[open] .room-check")'); button('關閉');button('復原一筆')
        wait('document.querySelector(".progress b").textContent==="0"')
        open_game('norinori','.nori-cell');drag('.nori-board','.nori-cell',0,3)
        wait('document.querySelectorAll(".nori-cell[data-mark=ink]").length===4');button('復原一筆');wait('!document.querySelector(".nori-cell[data-mark=ink]")')
        open_game('futoshiki','.futo-cell'); original=js('[...document.querySelectorAll(".futo-cell")].map(e=>e.textContent)')
        drag('.lattice','.futo-cell',0,3);wait('document.querySelector(".futo-cell.active").dataset.cell==="3"')
        assert js('[...document.querySelectorAll(".futo-cell")].map(e=>e.textContent)')==original
        tap('.guide-trigger');wait('!!document.querySelector("dialog.guide[open]")');button('關閉')
        print(f'{width}px: floor-plan direct painting + brief, domino drawing, Futoshiki selection without writing, help dialogs PASS')
finally:
    close_tab()
