# -*- coding: utf-8 -*-
"""ATLAS コーチ画面の通し試験（ローカル・本番には一切送らない）。
   python -X utf8 tests/e2e_coach.py <atlas-backup.json> <出力フォルダ>
   ・記録は書き出しファイルのコピーを端末(localStorage)に入れて使う＝テスト用の端末。クラウド(Supabase)とももへの送信は全部止める。
   ・ももへの送信は「にせのPC」で受け、1回目は失敗→やり直しで届くか、届いた中身に今回のセットが入っているかを確かめる。
"""
import json, sys, threading, http.server, socketserver, functools, time
from pathlib import Path
from playwright.sync_api import sync_playwright

BK, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
APP = Path(__file__).resolve().parents[1]
b = json.loads(BK.read_text(encoding="utf-8"))
settings = dict(b["settings"]); settings.update(onboarded=True, guideSeen=True, activeWorkout=None); settings.pop("coach", None)
seed = {"gym_exercises_v2": b["exercises"], "gym_logs_v2": b["logs"], "gym_routines_v3": b["routines"], "gym_bw_v1": b["bw"],
        "gym_meas_v1": b["meas"], "gym_settings_v1": settings, "gym_program_v1": b["prog"], "gym_dayinfo_v1": b["dayInfo"]}

PORT = 8765
class HH(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
H = functools.partial(HH, directory=str(APP))
class Q(socketserver.TCPServer): allow_reuse_address = True
srv = Q(("127.0.0.1", PORT), lambda *a, **k: H(*a, **k)); srv.RequestHandlerClass.log_message = lambda *a: None
threading.Thread(target=srv.serve_forever, daemon=True).start()

posts, calls = [], {"n": 0}
FAKE = "https://atlas-test-fake.trycloudflare.com"
res = {"checks": []}
def ok(name, cond, note=""):
    res["checks"].append({"name": name, "ok": bool(cond), "note": note}); print(("OK  " if cond else "NG  ") + name, note)

def route(r):
    u = r.request.url
    if u.startswith(f"http://127.0.0.1:{PORT}"):
        return r.continue_()
    if "fonts.googleapis" in u or "fonts.gstatic" in u:
        return r.continue_()
    if u.startswith("https://ntfy.sh/"):
        return r.fulfill(status=200, body=json.dumps({"message": FAKE}) + "\n")
    if u.startswith(FAKE + "/api/life/atlas"):
        return r.fulfill(status=200, content_type="application/json", headers={"Access-Control-Allow-Origin": "*"},
                         body=json.dumps({"ok": True, "videoCandidates": [], "summaryAt": "2026-12-19T22:00:00+09:00", "lastDate": "2026-12-19", "plans": [{"id": "PTEST1", "date": None, "part": "背中", "items": [{"name": "ラットプルダウン", "w": 66, "repMin": 8, "repMax": 10, "sets": 3}], "source": "ChatGPT（テスト）", "decidedAt": "2026-12-19T22:00:00+09:00"}], "policies": [{"text": "背中を優先（テスト）"}]}))
    if u.startswith(FAKE + "/api/life"):
        calls["n"] += 1
        if r.request.method == "OPTIONS":
            return r.fulfill(status=204, headers={"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "X-Key, Content-Type"})
        if calls["n"] == 1:
            return r.fulfill(status=502, body="down", headers={"Access-Control-Allow-Origin": "*"})   # 1回目はPCが止まっている想定
        posts.append({"url": u, "key": r.request.headers.get("x-key"), "body": r.request.post_data})
        return r.fulfill(status=200, content_type="application/json", headers={"Access-Control-Allow-Origin": "*"}, body='{"ok":true,"got":["gym_logs_v2"]}')
    return r.abort()   # クラウド(Supabase)・本物のもも・ほかの外部は全部止める

with sync_playwright() as p:
    br = p.chromium.launch()
    for vw, vh, tag in ((344, 882, "fold_closed"), (760, 840, "fold_open")):
        ctx = br.new_context(viewport={"width": vw, "height": vh}, device_scale_factor=2, is_mobile=True, has_touch=True, service_workers="block")
        ctx.route("**/*", route)
        ctx.add_init_script("""(s=>{ if(!localStorage.getItem('__seeded')){ for(const k in s) localStorage.setItem(k, JSON.stringify(s[k])); localStorage.setItem('__seeded','1'); localStorage.setItem('hayato_key','testkey'); } })(%s);""" % json.dumps(seed, ensure_ascii=False))
        pg = ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("dialog", lambda d: d.accept())
        pg.goto(f"http://127.0.0.1:{PORT}/index.html")
        pg.wait_for_selector("#ccHome", timeout=15000)
        n0 = pg.evaluate("logs.length"); pr0 = pg.evaluate("JSON.stringify(logs.slice(0,50))")
        pg.screenshot(path=str(OUT / f"{tag}_1_home.png"), full_page=False)
        if tag == "fold_closed":
            # 12/19 の取り込み（重複しないか：2回押しても増えない）
            pg.click("[data-imp=yes]"); time.sleep(0.3)
            n1 = pg.evaluate("logs.length")
            ok("12/19の肩トレを取り込み（3種目）", n1 - n0 == 3, f"{n0}→{n1}")
            pg.evaluate("settings.coach.imported={}; renderLog()"); pg.click("[data-imp=yes]"); time.sleep(0.3)
            ok("もう一度押しても重複しない", pg.evaluate("logs.length") == n1)
            ok("既存の記録は変わっていない", pg.evaluate("JSON.stringify(logs.slice(0,50))") == pr0)
            ok("メモ：重さの分からない2種目", "リバースペックフライ" in pg.evaluate("dayInfo['2026-12-19'].memo||''"))
            m = pg.evaluate("ATLAS_COACH.menuFor(shiftDate(todayStr(),1))")
            ok("次の部位（12/19が肩→翌日は脚）", m["part"] == "脚", m["part"] + " / " + m["why"])
            ok("脚のメニューが出る", len(m["items"]) >= 3, ", ".join(i["name"] for i in m["items"]))
            # 肩の日を選んで、本人の次回目標が入るか
            pg.evaluate("settings.coach.checkin={date:todayStr(),part:'肩'}; renderLog()")
            m2 = pg.evaluate("ATLAS_COACH.menuFor(todayStr())")
            sh = [i for i in m2["items"] if i["name"] == "ダンベルシュラッグ"]
            ok("肩の日：シュラッグは本人の目標 20kg×12回×3", bool(sh) and sh[0]["w"] == 20 and sh[0]["repMin"] == 12 and sh[0]["sets"] == 3, json.dumps(sh[:1], ensure_ascii=False)[:200])
            pg.screenshot(path=str(OUT / f"{tag}_2_home_shoulder.png"))
        # トレーニング開始 → ワンタップで記録
        pg.click("[data-cc=start]"); pg.wait_for_selector("#coachTr.show")
        pg.screenshot(path=str(OUT / f"{tag}_3_training.png"))
        w_before = pg.evaluate("ATLAS_COACH.coach().active.state[ATLAS_COACH.coach().active.menu.items[0].key].w")
        pg.click(".ct-reps button[data-r='12']"); time.sleep(0.3)
        st = pg.evaluate("(()=>{const a=ATLAS_COACH.coach().active;const it=a.menu.items[a.idx];const l=logs.find(x=>x.sid===a.sid&&x.exId===it.exId);return {sets:l&&l.sets,rest:a.restEndsAt?Math.round((a.restEndsAt-Date.now())/1000):null, stored: JSON.parse(localStorage.getItem('gym_logs_v2')).some(x=>x.sid===a.sid)}})()")
        ok(f"[{tag}] 回数を押すと記録される", st["sets"] and st["sets"][-1]["r"] == 12, json.dumps(st["sets"]))
        ok(f"[{tag}] 押した時点で端末に保存（保存ボタン不要）", st["stored"])
        ok(f"[{tag}] 休憩タイマーが自動で始まる", st["rest"] and st["rest"] > 30, f"残り{st['rest']}秒")
        pg.screenshot(path=str(OUT / f"{tag}_4_rest.png"))
        pg.click("[data-a=r30]"); r2 = pg.evaluate("Math.round((ATLAS_COACH.coach().active.restEndsAt-Date.now())/1000)")
        ok(f"[{tag}] +30秒", r2 >= st["rest"] + 25, f"{st['rest']}→{r2}")
        # 終わる時刻の保存：再読み込みしても残り時間が続く（画面を閉じてもずれない）
        pg.reload(); pg.wait_for_selector("#ccHome")
        r3 = pg.evaluate("Math.round((settings.coach.active.restEndsAt-Date.now())/1000)")
        ok(f"[{tag}] 再読み込み後も休憩の残りが続く・途中から再開できる", abs(r3 - r2) < 8, f"{r2}→{r3}")
        pg.click("[data-cc=resume]"); pg.wait_for_selector("#coachTr.show")
        pg.click("[data-a=rskip]")
        pg.click("[data-eff=r2]")
        pg.click("[data-a=wp]"); pg.click(".ct-reps button[data-r='10']"); time.sleep(0.2)
        pg.click("[data-a=undo]"); time.sleep(0.2)
        n_after_undo = pg.evaluate("(()=>{const a=ATLAS_COACH.coach().active;const it=a.menu.items[a.idx];const l=logs.find(x=>x.sid===a.sid&&x.exId===it.exId);return l.sets.length})()")
        ok(f"[{tag}] 取り消し", n_after_undo == 1)
        pg.click("[data-a=warm]"); pg.click(".ct-reps2 button[data-r='5']"); pg.click("[data-a=warm]")
        wu = pg.evaluate("(()=>{const a=ATLAS_COACH.coach().active;const it=a.menu.items[a.idx];return logs.find(x=>x.sid===a.sid&&x.exId===it.exId).warm.length})()")
        ok(f"[{tag}] ウォームアップは別に記録", wu == 1)
        pg.click("[data-a=side]"); pg.click(".ct-reps button[data-r='10']"); pg.click(".ct-reps button[data-r='9']")
        sides = pg.evaluate("(()=>{const a=ATLAS_COACH.coach().active;const it=a.menu.items[a.idx];return logs.find(x=>x.sid===a.sid&&x.exId===it.exId).sets.map(s=>s.side||'')})()")
        ok(f"[{tag}] 左右別の記録", sides[-2:] == ["L", "R"], str(sides))
        pg.click("[data-a=rskip]") if pg.query_selector("[data-a=rskip]") else None
        pg.click("[data-a=next]"); pg.click(".ct-reps button[data-r='8']")
        ok(f"[{tag}] 音声の言葉の読み取り（8キロ12回）", pg.evaluate("ATLAS_COACH.voiceCmd('8キロ12回')") is True)
        pg.screenshot(path=str(OUT / f"{tag}_5_training2.png"), full_page=True)
        pg.click("[data-a=end]"); time.sleep(0.5)
        ses = pg.evaluate("settings.coach.sessions.slice(-1)[0]")
        ok(f"[{tag}] 終了で保存（トレーニングID・開始/終了・部位・種目）", ses and ses["id"].startswith("S") and ses["start"] and ses["end"] and ses["items"], json.dumps(ses, ensure_ascii=False)[:300])
        ok(f"[{tag}] 終了後は途中の状態が消える", pg.evaluate("!settings.coach.active"))
        ok(f"[{tag}] 画面エラーなし", not errs, "; ".join(errs)[:300])
        # 第2の脳へ：1回目失敗→自動でやり直し
        t0 = time.time()
        while time.time() - t0 < 50 and not posts:
            pg.wait_for_timeout(1000)
        ok(f"[{tag}] 失敗してもやり直して第2の脳へ届く", bool(posts), f"呼び出し{calls['n']}回")
        if posts:
            body = json.loads(posts[-1]["body"]); lg = json.loads(body["gym_logs_v2"]); stt = json.loads(body["gym_settings_v1"])
            ok(f"[{tag}] 届いた中身に今回のセット・トレーニングIDがある", any(l.get("sid") == ses["id"] for l in lg))
            ok(f"[{tag}] 届いた中身にトレーニングの区切りがある", any(s["id"] == ses["id"] for s in stt.get("coach", {}).get("sessions", [])))
            (OUT / f"{tag}_posted_raw.json").write_text(json.dumps(body, ensure_ascii=False), encoding="utf-8")
        pg.wait_for_timeout(3500)
        ok(f"[{tag}] ChatGPTで決めたメニューを受け取る", pg.evaluate("settings.coach.plans.some(p=>p.id==='PTEST1')"))
        pg.evaluate("setTab('stats')"); pg.wait_for_selector("#ccStats"); pg.wait_for_timeout(1200)
        pg.screenshot(path=str(OUT / f"{tag}_6_stats.png"), full_page=False)
        pg.evaluate("setTab('more')"); pg.locator(".ar-settings").evaluate("(el)=>el.open=true"); pg.wait_for_selector("#ccSyncCard"); pg.wait_for_timeout(1200)
        pg.screenshot(path=str(OUT / f"{tag}_7_sync.png"), full_page=False)
        pg.evaluate("setTab('photos')"); pg.wait_for_timeout(800); ok(f"[{tag}] 写真に「横」がある", "横" in pg.inner_text("#view"))
        pg.evaluate("setTab('history')"); pg.wait_for_timeout(500); pg.evaluate("setTab('meal')"); pg.wait_for_timeout(500); pg.evaluate("setTab('pl')"); pg.wait_for_timeout(500)
        ok(f"[{tag}] 画面エラーなし（最後まで）", not errs, "; ".join(errs)[:300])
        posts.clear(); calls["n"] = 0
        ctx.close()
    br.close()
srv.shutdown()
(OUT / "result.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
print("合格", sum(c["ok"] for c in res["checks"]), "/", len(res["checks"]))
