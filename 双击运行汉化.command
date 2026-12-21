#!/bin/bash
# Finder 启动时工作目录不固定，始终使用启动器所在目录的管理面板。
SCRIPT_DIR="$(cd -- "$(dirname -- "$0")" && pwd)" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"

node_is_usable() {
  [ -n "$1" ] && [ -x "$1" ] && "$1" -e 'process.exit(((v)=>v[0]>18 || (v[0]===18 && v[1]>=18))(process.versions.node.split(".").map(Number)) ? 0 : 1)' >/dev/null 2>&1
}

NODE_BIN="$(command -v node 2>/dev/null)"
if ! node_is_usable "$NODE_BIN"; then
  # 由用户自己的 shell 加载配置，避免 Bash 解释 Zsh 语法；标记行隔离启动输出。
  NODE_BIN="$("${SHELL:-/bin/zsh}" -lic 'printf "\n__ANTIGRAVITY_NODE__=%s\n" "$(command -v node)"' </dev/null 2>/dev/null | sed -n 's/^__ANTIGRAVITY_NODE__=//p' | tail -n 1)"
fi
if ! node_is_usable "$NODE_BIN"; then
  # NVM 可能尚未写入 shell 配置，加载后必须显式选择默认版本。
  NODE_BIN="$(NVM_DIR="${NVM_DIR:-$HOME/.nvm}" /bin/bash -c '
    [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh" --no-use >/dev/null 2>&1 &&
    nvm use --silent default >/dev/null 2>&1 && command -v node
  ' </dev/null 2>/dev/null)"
fi

fail_start() {
  echo "$1"
  if [ -t 0 ]; then read -r -p '按回车关闭…' _; fi
  exit 1
}
cd "$SCRIPT_DIR" || fail_start '无法进入汉化目录。'
for file in localize.js index.html src/build-injection.js release-manager.js package-installer.js; do
  [ -r "$file" ] || fail_start "缺少 $file，请完整解压后运行。"
done
node_is_usable "$NODE_BIN" || fail_start '请安装 Node.js 18.18.0 或以上版本：https://nodejs.org/'
export PORT="${PORT:-3388}"
[[ "$PORT" =~ ^[1-9][0-9]{0,4}$ ]] && (( PORT <= 65535 )) || fail_start '端口必须为 1 至 65535。'
url="http://127.0.0.1:$PORT/"
echo "汉化管理面板 $url"
echo '请保留此窗口，按 Control+C 停止本次启动的服务。'
opener=''
if [ -z "$ANTIGRAVITY_NO_BROWSER" ]; then
  (
    for ((i=0;i<40;i++)); do
      if /usr/bin/curl --noproxy '*' -fsS --max-time 1 "$url" 2>/dev/null | grep -F '<title>Antigravity 汉化</title>' >/dev/null; then
        /usr/bin/open "$url" || echo "请手动打开 $url"
        exit 0
      fi
      sleep 0.25
    done
    echo "未检测到面板，请检查服务日志。"
  ) &
  opener=$!
fi
"$NODE_BIN" localize.js
status=$?
if [ "$status" -ne 0 ]; then
  if [ -n "$opener" ]; then kill "$opener" 2>/dev/null || true; fi
  fail_start "服务已退出（$status），请查看上方提示。"
fi
if [ -n "$opener" ]; then wait "$opener"; fi
