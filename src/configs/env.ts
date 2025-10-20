export const env = {
  port: process.env.PORT ? parseInt(process.env.PORT) : 3000,
  appDns: () => {
    return env.nodeEnv !== 'DEVELOPMENT' ? process.env.APP_DNS : 'localhost:' + env.port
  },
  wsUrl: () => {
    return env.nodeEnv !== 'DEVELOPMENT' ? 'wss://' + env.appDns() : 'ws://' + env.appDns()
  },
  apiUrl: () => {
    return env.nodeEnv !== 'DEVELOPMENT' ? 'https://' + env.appDns() : 'http://' + env.appDns()
  },
  dbUrl: process.env.DATABASE_URL ?? "",
  lineAccessToken: process.env.LINE_ACCESS_TOKEN ?? "",
  lineAPIUrl: process.env.LINE_API_URL ?? "",
  nodeEnv: process.env.NODE_ENV ?? "DEVELOPMENT"
};
