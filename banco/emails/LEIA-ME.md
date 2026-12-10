# E-mails do OliMoney (Supabase > Authentication > Emails > Templates)

Para cada modelo abaixo: abra a aba no Supabase, troque o **Subject** (assunto) pelo texto do arquivo `.assunto.txt`
e cole o conteúdo do `.html` no campo **Message body** (modo "Source"). Salve.

| Aba no Supabase | Arquivo |
|---|---|
| Confirm sign up | confirmar-cadastro.html |
| Reset password | recuperar-senha.html |
| Change email address | trocar-email.html |
| Magic link | link-de-acesso.html |

Não apague os trechos entre chaves, como `{{ .ConfirmationURL }}`: o Supabase troca eles sozinho.
