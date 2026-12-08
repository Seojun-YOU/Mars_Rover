import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './', // GitHub Pages의 하위 경로(/mars-rover/)에서도 파일을 찾게 한다
  plugins: [react()],
})
