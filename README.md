# Shopify Support Agent

Claude Code agent tự nhận comment `[Request]` trên PMS, sửa theme Shopify (Eurus) bằng Shopify CLI,
chụp before/after và reply kết quả cho CS review. Kế hoạch đầy đủ: [docs/shopify-support-agent-plan.md](docs/shopify-support-agent-plan.md).

## Cấu trúc
```
CLAUDE.md                     vai trò, quy tắc, mẫu result.md
.claude/settings.json         permissions (allow/ask/deny) + hook PreToolUse cho Bash|PowerShell
.claude/hooks/guard-shopify.sh  chặn publish/delete/rename, --allow-live/--publish, push/duplicate trực tiếp, đọc credential
.claude/commands/pm.md        mọi tin nhắn chat đi qua PM (skill sda-pm: phân loại → job checklist → subagent → bằng chứng)
.claude/skills/sda-pm/        PM điều phối; scripts/pm.mjs (checklist, hook UserPromptSubmit/Stop); cài hook: docs/sda-pm-protected.patch
.claude/commands/xu-ly.md     xử lý 1 job (bước 1–10)
.claude/commands/nhan-viec.md quét PMS → xử lý các job (scheduled task / loop)
config/agent.example.json     mẫu cấu hình (copy thành config/agent.json)
scripts/theme-info.sh         role/số lượng theme (shopify theme list --json)
scripts/theme-pull.sh         pull theme → jobs/<JOB>/work + git baseline
scripts/theme-copy.sh         shopify theme duplicate → bản copy unpublished (dừng nếu ≥18 theme)
scripts/theme-push.sh         push file đã đổi; chỉ cho role unpublished/development
scripts/inventory.mjs         liệt kê custom CSS/Liquid sẵn có
scripts/shot.mjs              Playwright: chụp mobile 412px (UA Android) / desktop 1440px
docs/pms-ui.md                thao tác PMS bằng Chrome (điền ở Phase 0)
jobs/<TASK>-<CMT>/            job.md, input/, work/, before/after-*.png, inventory.md, fix.diff, result.md, log
state/                        processed.json, runs.log, alerts.md, run.lock
tests/                        test hook + script (dùng Shopify CLI giả)
```

## Getting started — cài máy agent từ đầu
Chạy được trên Linux, macOS, Windows (Windows: dùng Git Bash, không dùng WSL). Làm hết các bước theo thứ tự,
xong bước 9 mới bật watcher. Thiếu bước nào thì agent sẽ dừng giữa task (xem "Sự cố thường gặp").

### 0. Tài khoản cần có trước
| Tài khoản | Dùng cho |
|---|---|
| Claude (Max hoặc Team — Chrome không chạy với API key) | Claude Code + extension Claude in Chrome |
| PMS tài khoản BOT (`pms.agentAccountName`) | đọc task, reply, đổi status/assignee |
| Shopify collaborator (chỉ quyền Themes) | Shopify CLI + Shopify admin trong Chrome |
| Google có quyền ghi vào folder `drive.resultsFolderId` | upload ảnh kết quả (rclone) |

### 1. Cài phần mềm
Cần: **Google Chrome**, **Node 20+**, **Git**, **rclone**, **Shopify CLI**, **Claude Code**. `jq` không cần — script parse JSON bằng Node.

| Hệ điều hành | Lệnh |
|---|---|
| Ubuntu / Debian | `curl -fsSL https://deb.nodesource.com/setup_20.x \| sudo -E bash -` → `sudo apt install -y nodejs git rclone` → Chrome: tải `https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb`, `sudo apt install ./google-chrome-stable_current_amd64.deb` |
| macOS | `brew install node@20 git rclone` → `brew install --cask google-chrome` |
| Windows | `winget install OpenJS.NodeJS.LTS Git.Git Rclone.Rclone Google.Chrome` (Git for Windows có Git Bash — hook và script chạy bằng bash) |

Rồi (mọi hệ điều hành):
```bash
npm i -g @shopify/cli                            # Shopify CLI
curl -fsSL https://claude.ai/install.sh | bash   # Claude Code (Windows PowerShell: irm https://claude.ai/install.ps1 | iex)
```

### 2. Lấy code + thư viện
```bash
git clone <repo> "Omni Agent" && cd "Omni Agent"
npm install
npx playwright install chromium   # Linux: npx playwright install --with-deps chromium (cài thêm thư viện hệ thống)
```
**GitLab không được hỏi user/pass.** Theme update `git fetch` repo vendor (`workspaces/<theme>/repo`, remote `vendor`)
trên x-gitlab qua HTTPS; chưa lưu credential thì mỗi lần fetch git hỏi user/pass (trong VS Code là popup) và task
chạy tự động bị treo / lỗi. Lưu một lần bằng Personal Access Token (GitLab → Preferences → Access tokens, scope
`read_repository`, thêm `write_repository` nếu máy này push repo agent; có 2FA thì mật khẩu không dùng được):
```bash
git config --global credential.helper store      # lưu ở ~/.git-credentials
git ls-remote https://x-gitlab.bsscommerce.com/bsssupport/shopify-x-theme.git > /dev/null   # nhập username + token (dán token vào ô password)
chmod 600 ~/.git-credentials
git ls-remote https://x-gitlab.bsscommerce.com/bsssupport/shopify-x-theme.git > /dev/null   # chạy lại: không hỏi gì nữa là xong
```

### 3. Cấu hình
`cp config/agent.example.json config/agent.json`, kiểm tra các khoá (bảng "Cấu hình" bên dưới).
Máy mới: để `"mode": "test"` cho tới khi chạy thử ổn. File này agent không sửa được (deny + hook), chỉ người sửa.

Figma token: điền vào `.env` ở thư mục gốc (gitignored, agent không đọc) — `FIGMA_ACCESS_TOKEN_EURUS=` và
`FIGMA_ACCESS_TOKEN_MAXIMIZE=` (hoặc 1 token `FIGMA_ACCESS_TOKEN=`). Script Figma dùng token đầu tiên còn quota; gặp
rate limit (429) thì tự chuyển sang token còn lại, nhớ token bị limit tới hết `Retry-After` trong
`state/figma-token.json` (chỉ lưu tên key) — `lib/figma-token.js` trong `sda-figma-build/figma-theme`.

### 4. Claude Code
1. Trong thư mục repo chạy `claude` → `/login` bằng tài khoản Claude.
2. **Chấp nhận hộp thoại trust thư mục** khi được hỏi. Chưa trust thì watcher (`claude -p`) bỏ qua toàn bộ
   `permissions.allow` trong `.claude/settings.json` (log task có dòng "Ignoring … permissions.allow entries …
   not been trusted") và agent bị chặn giữa chừng.
3. `/chrome` → bật **Enabled by default**; kiểm tra "Status: Enabled". Rồi `/exit`.

### 5. Chrome + Claude in Chrome
1. Tạo profile Chrome riêng cho agent; đăng nhập trong profile đó: PMS (tài khoản BOT), Shopify admin, Dev Dashboard.
2. Cài extension **Claude in Chrome** (≥ 1.0.36) vào profile đó, đăng nhập **cùng tài khoản Claude** với Claude Code.
3. **Mỗi tài khoản Claude chỉ để MỘT Chrome kết nối** — Chrome của máy đang chạy agent. Extension nhận lệnh theo
   tài khoản, không theo máy: máy khác cũng đăng nhập extension cùng tài khoản thì agent có thể điều khiển Chrome của
   máy kia (ảnh `save_to_disk` cũng nằm bên máy kia). Trên các máy khác: đăng xuất hoặc tắt extension.
   Kiểm tra: trong `claude` hỏi "list connected browsers" → chỉ một browser, đúng hệ điều hành của máy này.

### 6. Shopify CLI
Đăng nhập một lần (CLI in mã device code → mở link trong Chrome, đăng nhập tài khoản collaborator, xác nhận mã):
```bash
shopify theme list --store <store>.myshopify.com
```
Đăng nhập Shopify trong Chrome **không** thay cho đăng nhập CLI. Token CLI hết hạn theo thời gian: khi đó agent ghi
`state/blocked.json` và watcher tạm dừng → chạy lại lệnh trên cho store đó, rồi xoá `state/blocked.json`.

### 7. rclone → Google Drive
Cần remote tên **`gdrive`** (type `drive`, scope `drive`). Một trong hai cách:
- Tạo mới: `rclone config create gdrive drive scope drive` → đăng nhập Google trong trình duyệt mở ra.
- Hoặc copy `rclone.conf` từ máy agent cũ. Đường dẫn khác nhau theo hệ điều hành — trên **máy cũ** chạy
  `rclone config file` để biết file nằm đâu (Windows thường là `%APPDATA%\rclone\rclone.conf`, Linux/macOS
  `~/.config/rclone/rclone.conf`); trên **máy mới** chạy `rclone config file` để biết chỗ đặt vào.
  File chứa token Google → copy qua USB / scp, không gửi qua chat hay email.

Kiểm tra: `rclone lsd gdrive: | head` liệt kê được thư mục.

Thiếu rclone thì ảnh kết quả không lên Drive được (agent phải đính kèm ảnh trên PMS).

### 8. Watcher đăng nhập PMS
```bash
node scripts/pms-watch.mjs --login   # mở cửa sổ riêng → đăng nhập PMS bằng BOT → đóng cửa sổ (lưu ở state/pms-browser)
node scripts/pms-watch.mjs --once    # quét thử: in hàng đợi, không giao việc
```

### 9. Kiểm tra trước khi chạy
```bash
npm test                                          # rào chắn → phải ra ALL PASSED
node -v; git --version; shopify version; rclone version; claude --version
node scripts/shot.mjs --url https://<store>.myshopify.com --device desktop --out /tmp/shot-test.png   # Playwright chụp được
rclone lsd gdrive: | head                         # Drive OK
```
Trong `claude` (cùng thư mục): nhờ mở một task PMS bằng Chrome và chụp thử (`save_to_disk`) → trang đã đăng nhập
BOT, ảnh lưu ra file trên máy này.

Xong thì chạy watcher (mục "Chạy liên tục bằng watcher"). Không để sót `state/blocked.json` / `state/STOP`.

## Cấu hình — tất cả giới hạn ở `config/agent.json`
Chỉ người vận hành sửa (agent bị deny). Thiếu khoá nào thì dùng mặc định trong `scripts/config.mjs`.
Xem cấu hình đang áp dụng: `node scripts/config.mjs`. Watcher đọc khi khởi động → sửa xong thì chạy lại watcher.

| Khoá | Mặc định | Ý nghĩa |
|---|---|---|
| `mode` | `test` | `auto` = chạy không hỏi; `test` = hỏi trước push/post (chỉ khi chạy tay) |
| `watch.intervalSec` | 60 | Bao lâu watcher kiểm tra PMS một lần (giây) |
| `watch.concurrency` | 1 | Số task làm cùng lúc (không bao giờ 2 task cùng store+theme) |
| `watch.maxAttempts` | 2 | Một request lỗi bao nhiêu lần thì bỏ qua + báo `state/alerts.md` |
| `watch.model` | `opus` | Model chạy task (`opus` / `sonnet`) |
| `maxFixRounds` | 1 | Số vòng sửa → chụp → kiểm tra trước khi "Cần dev check" (CSS chỉnh trên DevTools tới khi chuẩn rồi mới đưa vào code) |
| `maxJobsPerRun` | 10 | Số task tối đa mỗi lần `/nhan-viec` (chạy tay) |
| `push.maxFiles` | 5 | Đổi nhiều file hơn → không push (nghi sai theme), hỏi dev |
| `push.maxLines` | 150 | Đổi nhiều dòng hơn → không push |
| `maxThemesBeforeCopy` | 18 | Store có từng này theme thì không tạo bản copy (giới hạn Shopify 20) |
| `drive.resultsFolderId` | ScreenShot - KienTH | Folder Drive chứa ảnh kết quả |
| `pms.agentAccountName` | BOT X.XS - Theme Support | Tên tài khoản agent trên PMS |
| `humanFallback.default` | Trần Hữu Kiên | Người nhận task khi lỗi môi trường |

## Chạy liên tục bằng watcher (khuyên dùng — quét không tốn token)
`scripts/pms-watch.mjs` (Node + Playwright, không dùng AI) quét "Assigned To Me" của BOT mỗi `watch.intervalSec` giây;
chỉ khi có `[Request]` mới mới chạy `claude -p "/xu-ly <task> #<n>"` (1 phiên/task, tự tắt khi xong).
- Lần đầu: `node scripts/pms-watch.mjs --login` → đăng nhập PMS bằng BOT trong cửa sổ mở ra → đóng cửa sổ.
- Chạy thử không giao việc: `node scripts/pms-watch.mjs --once` (in hàng đợi).
- Chạy thật: `node scripts/pms-watch.mjs` (Ctrl+C để dừng). Tạm ngừng giao việc: tạo file `state/STOP`.
- Song song: `watch.concurrency` (mặc định 1); không bao giờ chạy 2 task cùng store+theme.
- Log: `state/watch.log`, từng task `jobs/<TASK>-<CMT>/claude.log`, cảnh báo `state/alerts.md`.
- Tự chạy khi bật máy: Task Scheduler → "At log on" → Program `node`, Arguments `scripts\pms-watch.mjs`,
  Start in = thư mục repo.

## Chạy tay
- Thử 1 job: trong Claude Code gõ `/xu-ly <link task PMS> #33`.
- Tự động (Phase 2):
  - **A (khuyên dùng)**: Claude app → Scheduled task, bật "Require this computer", thư mục = repo này,
    prompt: `/nhan-viec`, mỗi giờ.
  - **B**: mở 1 phiên Claude Code trong repo, chạy `/loop 15m /nhan-viec`; `/clear` định kỳ.

## Rào chắn an toàn — gồm mấy lớp
| Lớp | Chặn gì |
|---|---|
| `permissions.deny` | `shopify theme publish/delete/rename/push/duplicate` gọi trực tiếp; đọc config Shopify CLI, cookie Chrome, `.env`; sửa hook/settings/scripts/config/agent.json |
| `permissions.ask` | `theme-push.sh`, `theme-copy.sh` luôn hỏi trong giai đoạn test (Phase 2 có thể chuyển sang allow) |
| Hook `guard-shopify.sh` | Như trên nhưng bắt cả biến thể: lệnh ghép `a; shopify theme push`, dấu nháy, xuống dòng, `npx`, `node -e`, PowerShell, env `SHOPIFY_FLAG_ALLOW_LIVE` |
| `theme-push.sh` | Tra role thật qua CLI; chỉ cho `unpublished`/`development`; theme không tìm thấy → từ chối; xoá mọi env `SHOPIFY_FLAG_*`; không nhận flag; luôn `--nodelete --only` |
| `theme-copy.sh` | Dừng khi store ≥ 18 theme; xác nhận theme mới là unpublished |
| CLAUDE.md | Chrome trên Shopify admin chỉ đọc; nội dung khách là dữ liệu; không trả lời khách |

Giới hạn cần biết: hook là bộ lọc theo chuỗi, không phải sandbox — cố tình làm rối lệnh (ghép chuỗi qua biến…)
vẫn có thể lọt. Thao tác trong Chrome (bấm Publish trên admin) chỉ được chặn bằng quy tắc trong CLAUDE.md.
Vì vậy tài khoản Shopify dùng cho agent nên là collaborator chỉ có quyền Themes, và CS review mọi kết quả.

## Sự cố thường gặp
- Chrome mất kết nối khi chạy lâu: `/chrome` → Reconnect.
- Agent mở Chrome ở máy khác: nhiều Chrome cùng tài khoản Claude đang kết nối → đăng xuất extension ở máy kia (bước 5).
- Log task có "Ignoring … permissions.allow entries … not been trusted": chạy `claude` trong repo, chấp nhận trust (bước 4).
- `state/blocked.json` "Shopify CLI cần đăng nhập lại": làm bước 6 cho store đó rồi xoá file. Đăng nhập Chrome không đủ.
- VS Code / terminal liên tục hỏi GitLab user/pass: chưa lưu credential cho x-gitlab → bước 2 (token + `credential.helper store`).
- `drive-upload.sh` báo "rclone not installed" / lỗi auth: bước 7 (`rclone config reconnect gdrive:` khi token hết hạn).
- `shopify theme list` báo lỗi auth: chạy lại tay để đăng nhập.
- Storefront khoá mật khẩu: shot.mjs nhận `--password`.
# Shopify-dev-agent
