function isAbort(error, signal) {
  return signal?.aborted || error?.name === 'AbortError'
}

const HERMES_INTENT = /(?:帮我|请你|给我|替我)?(?:搜索|查找|查询|检查|打开|关闭|创建|删除|修改|编辑|运行|执行|测试|修复|安装|卸载|部署|发送|下载|上传|截图|看屏|分析屏幕|读取|写入|整理文件|提醒|定时)|(?:代码|文件|项目|终端|命令|网页|新闻|天气|版本|端口|进程|磁盘|系统状态|远程服务)/

export function shouldUseLocalVoice(query = '') {
  const text = String(query || '').trim()
  return Boolean(text) && text.length <= 120 && !HERMES_INTENT.test(text)
}

export function resolveVoiceRoute({ query = '', mode = 'task', voiceRoute = 'auto' } = {}) {
  if (mode === 'rp') return 'rp'
  if (voiceRoute === 'always-agent') return 'hermes'
  if (voiceRoute === 'chat-only') return 'local'
  return shouldUseLocalVoice(query) ? 'local' : 'hermes'
}

export async function routeVoiceReply({ messages, query = '', localClient, hermesClient, signal, mode = 'task', voiceRoute = 'auto' }) {
  const route = resolveVoiceRoute({ query: query || messages?.at(-1)?.content, mode, voiceRoute })
  if (route === 'rp') throw new Error('RP voice turns must use the isolated RP backend')
  if (route === 'hermes') {
    try {
      const reply = await hermesClient.chat(messages, { signal })
      return { reply, provider: 'hermes' }
    } catch (error) {
      if (isAbort(error, signal)) throw error
      return { reply: '当前高级操作服务未连接，这个请求暂时无法执行。普通聊天仍可以继续。', provider: 'unavailable', fallbackReason: String(error?.message || error).slice(0, 160) }
    }
  }
  try {
    const reply = await localClient.chat(messages, { signal })
    return { reply, provider: 'ollama' }
  } catch (error) {
    if (isAbort(error, signal)) throw error
    const reply = await hermesClient.chat(messages, { signal })
    return {
      reply,
      provider: 'hermes',
      fallbackReason: String(error?.message || error).slice(0, 160)
    }
  }
}
