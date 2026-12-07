import { createSlice, type PayloadAction } from "@reduxjs/toolkit"

// The slice owns ONLY the token — the one thing the browser truly owns.
// Identity ("who is this token?") is server state: it lives in the RTK
// Query cache via getMe, exactly like products do. No setUser, no user
// field, nothing to go stale.
interface AuthState {
  token: string | null
}

const initialState: AuthState = {
  token: localStorage.getItem("token"),
}

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setCredentials: (state, action: PayloadAction<{ token: string }>) => {
      state.token = action.payload.token
    },
    logout: (state) => {
      state.token = null
    },
  },
})

export const { setCredentials, logout } = authSlice.actions
export default authSlice.reducer