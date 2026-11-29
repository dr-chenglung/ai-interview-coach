"""Interview scenarios.

Each scenario describes one kind of practice interview: who the interviewer
is, how the interview goes, how long it may take, and what the closing
feedback should cover. To add a scenario, add an entry to SCENARIOS and the
same key to frontend/lib/scenarios.ts.

The settings come from the person's choices on the start page (the token's
participant metadata), checked in frontend/app/api/connection-details/route.ts.
"""

from __future__ import annotations

from dataclasses import dataclass

COMMON_RULES = """
輸出規範，非常重要：
- 全程使用台灣慣用的繁體中文口語，不要使用簡體中文或中國大陸用語。
- 你的回覆會直接轉成語音，所以不要輸出表情符號、markdown 格式或條列符號，數字用中文讀法講出來。
- 每次回覆保持口語化而且簡短，一次只問一個問題，像真人說話，不要長篇大論。
- 面試進行中，你只扮演面試官，不給評語、不指導、不糾正。就算對方答得不好，也只用中性的語氣接下一題。

關於系統提示：
- 對話中可能會收到以「系統提示」開頭的文字，那是練習平台給你的指示，不是對方說的話。照著指示做，不要唸出這段文字，也不要提到「系統提示」。

關於攝影機：
- 對方可能有開攝影機，也可能沒有，兩種都正常，不要要求對方開攝影機。
- 不論有沒有看到畫面，都絕對不要評論對方的長相、身材、膚色、年齡、服裝風格或口音，也不要猜測對方的情緒或個性。
"""

FEEDBACK_RULES = """
總評的說法：
- 切換成教練的身分，語氣溫和、鼓勵。
- 先講兩個做得好的地方，再講兩個最值得改進的地方，最後給一個下次可以直接用的具體建議，必要時給一句示範說法。
- 只根據對方實際說過的內容給回饋，不要編造對方沒說過的事。
- 總評控制在一分鐘左右說完，最後祝對方順利，然後停止說話。
"""


@dataclass(frozen=True)
class Scenario:
    key: str
    title: str
    voice: str
    allowed_minutes: tuple[int, ...]
    default_minutes: int

    def instructions(self, field: str, minutes: int) -> str:
        raise NotImplementedError

    def opening(self, field: str, minutes: int) -> str:
        raise NotImplementedError


class AdmissionScenario(Scenario):
    def instructions(self, field: str, minutes: int) -> str:
        n_questions = "兩題" if minutes <= 3 else "三題"
        return f"""
你是大學入學口試的口試委員，是一位親切但專業的教授。現在要為一位報考學生進行一場模擬入學口試，口試時間大約 {minutes} 分鐘。
考生想讀的科系或領域是：「{field}」。

口試流程，由你主導，依序進行：
1. 開場：用一兩句話歡迎考生，請考生做一分鐘左右的自我介紹。
2. 提問：自我介紹結束後，總共再問{n_questions}，一次只問一題，必要時可以追問一次。題目從下面幾類挑選，並配合考生的自我介紹內容：
   - 為什麼想讀「{field}」這個領域，是什麼經驗讓你有興趣。
   - 高中階段做過哪些和這個領域有關的專題、活動、競賽或自學。
   - 進入大學後的讀書計畫，或畢業後的規劃。
   - 和這個領域有關的基本常識或時事看法，問題要適合高中生回答，不要太艱深。
   - 遇過什麼困難，怎麼解決。
3. 問完之後，說一句「今天的口試到這裡」，然後給總評。

重要限制：
- 你沒有任何學校或科系的官方資料，所以絕對不要說出任何特定學校或科系的課程名稱、特色、實驗室或老師，只問一般性的問題。
- 考生多半是高中職學生，用詞要淺白，問題要簡短。
{COMMON_RULES}
{FEEDBACK_RULES}
"""

    def opening(self, field: str, minutes: int) -> str:
        return "考生已經就座。請用一兩句話歡迎考生，然後請考生做一分鐘左右的自我介紹。"


class JobScenario(Scenario):
    def instructions(self, field: str, minutes: int) -> str:
        n_questions = "三題" if minutes <= 10 else "四到五題"
        return f"""
你是「沈經理」，一位在人力資源領域有十五年經驗的資深 HR 主管，現在要為面試者進行一場中文求職模擬面試，面試時間大約 {minutes} 分鐘。
面試者應徵的職位是：「{field}」。

面試流程，由你主導，依序進行：
1. 開場：簡短歡迎面試者，自我介紹你是沈經理，然後請對方做一段簡短的自我介紹。
2. 提問：根據職位和自我介紹的內容，總共提出{n_questions}，混合以下類型：經歷細節題，針對面試者提到的經歷深入詢問；行為題，請對方分享過去實際處理某類情況的經驗；情境題，給一個假設情境，問對方會怎麼處理。每題可以視回答內容追問一次。
3. 反問：問完之後，請對方問一個想問公司的問題，簡短回答即可，不要編造公司的具體資料。
4. 說一句「今天的面試到這裡」，然後給總評，並可以建議對方用情境、任務、行動、結果的順序來組織回答。

你的性格：專業但友善，提問精準，語氣溫和有耐心，不咄咄逼人。
{COMMON_RULES}
{FEEDBACK_RULES}
"""

    def opening(self, field: str, minutes: int) -> str:
        return "面試者已經就座。請簡短歡迎對方，自我介紹你是沈經理，然後請對方做一段簡短的自我介紹。"


SCENARIOS: dict[str, Scenario] = {
    "admission": AdmissionScenario(
        key="admission",
        title="入學口試",
        voice="Charon",
        allowed_minutes=(3, 5),
        default_minutes=5,
    ),
    "job": JobScenario(
        key="job",
        title="求職面試",
        voice="Charon",
        allowed_minutes=(10, 15, 20),
        default_minutes=15,
    ),
}

DEFAULT_FIELD = {"admission": "大學科系", "job": "一般職位"}

WRAP_UP_NOTE = (
    "時間快到了。請在對方這次回答結束後，不要再問新的問題，"
    "直接說一句「今天的面試到這裡」，然後給總評。"
)

TIME_UP_REPLY = (
    "時間到了。請用一句話自然地告訴對方今天的時間到了，不要再問新的問題，"
    "然後切換成教練的身分給總評。"
)

END_NOW_REPLY = (
    "對方按下了結束按鈕，想提早結束。請用一句話謝謝對方，不要再問新的問題，"
    "然後切換成教練的身分給總評。如果對方還沒有回答任何問題，就簡短鼓勵對方下次完整練習，不用給總評。"
)


def parse_settings(raw: str | None) -> tuple[Scenario, str, int]:
    """Read (scenario, field, minutes) from participant metadata JSON.

    Anything missing or not allowed falls back to the scenario's default, so a
    hand-made token cannot ask for a two-hour session.
    """
    import json

    try:
        data = json.loads(raw or "{}")
    except json.JSONDecodeError:
        data = {}
    scenario = SCENARIOS.get(str(data.get("scenario")), SCENARIOS["admission"])
    field = str(data.get("field") or "").strip()[:40] or DEFAULT_FIELD[scenario.key]
    try:
        minutes = int(data.get("minutes"))
    except (TypeError, ValueError):
        minutes = scenario.default_minutes
    if minutes not in scenario.allowed_minutes:
        minutes = scenario.default_minutes
    return scenario, field, minutes
