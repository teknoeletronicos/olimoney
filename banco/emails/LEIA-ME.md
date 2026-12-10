# E-mails do OliMoney (Supabase > Authentication > Emails > Templates)

Para cada modelo: abra a aba no Supabase, troque o **Subject** pelo texto do arquivo `.assunto.txt`
e cole o conteúdo do `.html` no campo **Message body** (modo Source). Salve.

| Aba no Supabase | Arquivo |
|---|---|
| Confirm sign up | confirmar-cadastro.html |
| Reset password | recuperar-senha.html |
| Change email address | trocar-email.html |
| Magic link | link-de-acesso.html |

Não apague os trechos entre chaves, como `{{ .ConfirmationURL }}`: o Supabase troca sozinho.
O logo vem de https://olimoney.vercel.app/icons/icon-192.png (precisa estar publicado).
Para o nome do remetente aparecer bonito, use **Sender name = OliMoney** em Authentication > Emails > SMTP Settings.
