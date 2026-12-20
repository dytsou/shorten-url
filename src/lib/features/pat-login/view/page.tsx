import { raw } from 'hono/utils/html'
import { renderDocument } from '../../../shared/render.tsx'
import { LoginForm } from './components/LoginForm.tsx'
import { loginStyles } from './styles.ts'

export function loginPage({
  next,
  failed,
}: {
  next: string
  failed: boolean
}): Promise<string> {
  return renderDocument(
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Enter access token</title>
        <style>{raw(loginStyles)}</style>
      </head>
      <body>
        <LoginForm next={next} failed={failed} />
      </body>
    </html>,
  )
}
