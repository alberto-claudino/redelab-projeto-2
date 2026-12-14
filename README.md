# RedeLab — Projeto 2

Plataforma de Streaming Acadêmico para Redes de Computadores 2 da UPE. O laboratório executa em uma máquina, com Python na origem HTTP e Caddy na borda HTTPS.

## Iniciar no Windows

1. Tenha Python 3 no PATH e Caddy 2.8 ou posterior. O executável do Caddy pode ficar no PATH ou em `borda-cdn/caddy.exe`. [Download oficial do Caddy](https://caddyserver.com/download)
2. Na pasta do projeto, execute `./iniciar.ps1` no PowerShell. Deixe o terminal aberto. Se necessário, use `-Python 'C:\caminho\python.exe'` e `-Caddy 'C:\caminho\caddy.exe'`.
3. Com o Caddy em execução, abra outro PowerShell como administrador e rode `caddy trust`. Use o caminho do mesmo executável caso ele esteja fora do PATH. Isso instala a CA local da borda para o navegador confiar no HTTPS. [Comando caddy trust](https://caddyserver.com/docs/command-line#caddy-trust)
4. Para usar o nome da demonstração, abra o arquivo `C:\Windows\System32\drivers\etc\hosts` como administrador e acrescente a linha abaixo. O endereço [localhost:8443/player.html](https://localhost:8443/player.html) também funciona com a CA instalada.

```text
127.0.0.1 cdn.poli.upe.br origin.poli.upe.br
```

Abra [cdn.poli.upe.br:8443/player.html](https://cdn.poli.upe.br:8443/player.html) e entre com **aluno / 1234**. Essa senha é para a execução local do laboratório. Para escolher outra, execute `caddy hash-password` e coloque o hash em `$env:CDN_PASSWORD_HASH` antes de iniciar. Use Ctrl+C no terminal principal para encerrar.

Para conferir a resolução local, rode `ping -4 cdn.poli.upe.br` e procure `127.0.0.1`. Rode também `nslookup cdn.poli.upe.br` para comparar com o resultado do servidor DNS consultado. O `nslookup` consulta DNS diretamente.

O arquivo [aula_dns_cache.html](origem/aula_dns_cache.html) abre diretamente no navegador, inclusive offline. O modo `./iniciar.ps1 -SomenteOrigem` abre a origem em [127.0.0.1:8000/player.html](http://127.0.0.1:8000/player.html) para conferir o vídeo e o caminho HTTP.

## Demonstrar HTTP e cache

| Ação no painel | O que observar |
| --- | --- |
| **Baixar via origem** | HTTPS até a borda e HTTP até a origem, com `Cache-Control: no-store`. Cada clique chega à porta 8000. |
| **Novo ensaio → Baixar via CDN** | Uma URL inédita força o primeiro GET até a origem. Espera-se `200`, `Last-Modified` e `Cache-Control: public, max-age=60`. |
| **Baixar via CDN** novamente em até 60 s | O cache HTTP do navegador entrega a cópia. A coluna de tamanho na aba Network indica cache e a captura no loopback fica sem um novo GET para o vídeo. Deixe **Disable cache** desmarcado. |
| **Revalidar (304)** | O player envia `If-Modified-Since` com o valor recebido em `Last-Modified`. Com o arquivo intacto, a origem responde `304` sem corpo. |
| **Exportar CSV** | Salva as medições do player, incluindo tempo de download e bytes de transferência informados pelo navegador quando disponíveis. |

O Caddy termina o TLS, autentica com Basic Auth e repassa a requisição em loopback, removendo as credenciais do trecho até a origem. O navegador armazena a cópia por até 60 segundos. A origem simula 650 ms de latência para o vídeo. Use `-AtrasoMs 0` para desativar o atraso.

Para capturar no Wireshark, selecione o adaptador de loopback do Npcap. Use `tcp.port == 8000 && http` para o HTTP interno e `tcp.port == 8443` para TCP/TLS na borda. Inicie a captura antes de abrir a página para observar a conexão inicial. No MISS e no 304, abra o pacote HTTP e confira a URL e os cabeçalhos. No HIT, compare a captura com a aba Network do navegador.

## Demonstrar DNS

Clique em **Consultar domínio** e acompanhe a consulta recursiva ao resolvedor e as consultas iterativas à Raiz, ao TLD e ao autoritativo. Consulte de novo antes do TTL expirar para ver a resposta direta do resolvedor. Para demonstrar a falha, limpe o cache, ative **Simular falha no autoritativo** e faça uma nova consulta.
