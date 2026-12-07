// 말씀동행 사이트 서버: 화면(정적 파일)을 그대로 보여 줘요.
export default {
  async fetch(req, env) { return env.ASSETS.fetch(req) },
}
