import Axios from "axios"

import { API_CONFIG } from "./config"
import { requestInterceptor } from "./interceptors/request.interceptor"
import { resetSessionExpiredNotice } from "./auth/session-notice"
import { responseErrorInterceptor } from "./interceptors/response.interceptor"

export const AXIOS_INSTANCE = Axios.create({
  baseURL: API_CONFIG.baseURL,

  withCredentials: true,
})

AXIOS_INSTANCE.interceptors.request.use(requestInterceptor)

AXIOS_INSTANCE.interceptors.response.use((response) => {
  // A working response means the session is alive again (a refresh landed, or the user signed
  // back in), so the next expiry is worth announcing again (#1555).
  resetSessionExpiredNotice()
  return response
}, responseErrorInterceptor)
