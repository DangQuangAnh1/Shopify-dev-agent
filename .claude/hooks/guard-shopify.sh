#!/usr/bin/env bash
# PreToolUse guard cho Bash và PowerShell (SAFE-01, SAFE-05).
# Exit 2 = chặn lệnh; stderr được gửi lại cho agent. Lỗi parse input → chặn (fail-closed).
#
# Lưu ý: script theme-push.sh/theme-copy.sh gọi `shopify` BÊN TRONG, hook chỉ thấy lệnh cấp ngoài
# (vd `bash scripts/theme-push.sh ...`). Vì vậy mọi lệnh có chữ "theme push"/"theme duplicate"
# xuất hiện trực tiếp trong command đều bị chặn, kể cả khi ghép sau một lệnh hợp lệ.

block() { echo "BLOCKED by guard-shopify: $*" >&2; exit 2; }

input="$(cat)"
cmd="$(printf '%s' "$input" | node -e '
  let s = ""; process.stdin.on("data", d => s += d).on("end", () => {
    try { const j = JSON.parse(s); process.stdout.write(String((j.tool_input && j.tool_input.command) || "")); }
    catch (e) { process.exit(1); }
  });')" || block "không đọc được input của hook (cần node trong PATH)."

# Chuẩn hoá: bỏ dấu nháy/escape, gộp khoảng trắng, để `shopify "theme" push` hay xuống dòng không lách được.
norm="$(printf '%s' "$cmd" | tr '\n\r\t' '   ' | sed -E "s/[\"'\`\\\\^]//g; s/[[:space:]]+/ /g")"

# SAFE-01: thao tác nguy hiểm với theme
if printf '%s' "$norm" | grep -Eqi '(^|[^a-z0-9_-])theme[ :]+(publish|delete|rename)([^a-z0-9_-]|$)'; then
  block "publish/delete/rename theme bị cấm. Việc này chỉ người làm."
fi
if printf '%s' "$norm" | grep -Eqi -- '--allow-live|--publish([^a-z0-9_-]|$)|SHOPIFY_FLAG_(ALLOW_LIVE|PUBLISH|LIVE)'; then
  block "--allow-live/--publish (hoặc env SHOPIFY_FLAG_*) bị cấm."
fi
if printf '%s' "$norm" | grep -Eqi '(^|[^a-z0-9_-])theme[ :]+(push|duplicate|share)([^a-z0-9_-]|$)'; then
  block "chỉ push qua 'bash scripts/theme-push.sh <store> <theme_id> <work_dir> [files]' và tạo copy qua 'bash scripts/theme-copy.sh'."
fi

# SAFE-05: không đọc credential
if printf '%s' "$norm" | grep -Eqi 'shopify-cli-kit|\.config/shopify|Preferences/shopify|Login Data|User Data|/Cookies|(^|[ /=])\.env([ ;|&>)]|$)'; then
  block "không được đọc credential/cookie/.env (SAFE-05)."
fi

# Không cho sửa rào chắn qua shell (Edit/Write đã bị deny trong settings.json).
# Chỉ chặn khi file được bảo vệ là đích của lệnh ghi/xoá; chạy script (kể cả kèm 2>&1) vẫn được.
protected='(\.claude/(hooks|settings)|scripts/(theme-[a-z]+\.sh|lib/)|config/agent\.json)'
writers='(rm|mv|cp|sed -i|chmod|tee|truncate|dd|git (checkout|restore)|Set-Content|Remove-Item|Move-Item|Copy-Item|Out-File|Add-Content|Clear-Content)'
if printf '%s' "$norm" | grep -Eqi "(^|[ ;|&(])${writers} [^;|&]*${protected}|>>? ?[^ ;|&]*${protected}"; then
  block "không được sửa/xoá hook, settings, config/agent.json hoặc scripts/theme-*.sh."
fi

# Approvals are written only by the watcher (human set "Deploy") — the agent must never touch them.
if printf '%s' "$norm" | grep -Eqi 'state/approvals'; then
  block "state/approvals chỉ do watcher ghi khi người review chọn Deploy."
fi

# Never push store branches to the vendor (product) repo.
if printf '%s' "$norm" | grep -Eqi '(^|[ ;|&])git( -C [^ ]+)? push [^;|&]*vendor'; then
  block "push lên repo vendor (sản phẩm) bị cấm."
fi

exit 0
