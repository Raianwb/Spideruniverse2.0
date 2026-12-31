# Spideruniverse — Android offline

Projeto Android que incorpora uma compilação local do jogo 3D Spideruniverse. O WebView usa aceleração de hardware e carrega os arquivos empacotados no APK em `app/src/main/assets/game`. O Manifest Android **não solicita a permissão INTERNET**; o wrapper não abre o jogo hospedado e bloqueia navegações externas.

## Modelo do personagem principal

O modelo Miles Morales enviado pelo usuário está integrado em `game/models/SpideruniversePlayer.glb`. O GLB contém uma textura PNG incorporada de 1024 × 1024. O pipeline combina suas seis malhas skinned e remapeia o rig Mixamo para os nomes esperados pelo controlador procedural Spideruniverse.

A atribuição exigida pelo modelo CC BY 4.0 está em `game/models/ATTRIBUTION.md`. A licença deve acompanhar qualquer distribuição que inclua o modelo.

## O que o perfil Android desativa

- Multiplayer, salas, convites e presença de outros jogadores.
- Consultas e envio de placares, estatísticas, tentativas e telemetria remotos.
- Catálogo/publicação de cursos comunitários e cadastro de e-mail.
- Rádio/serviços remotos e navegação para páginas externas.

O modo individual, a cidade local, os controles touch, mapas e cursos locais permanecem. Recordes e preferências são mantidos no armazenamento local do WebView.

## Gerar o APK

1. Envie o conteúdo deste projeto à raiz do repositório `Raianwb/Spideruniverse`, preservando a pasta `.github`.
2. O personagem Miles Morales já está incluído em `game/models/SpideruniversePlayer.glb`. A atribuição CC BY 4.0 está em `game/models/ATTRIBUTION.md`.
3. Abra **Actions → Build Spideruniverse Offline APK → Run workflow**.
4. Ao concluir, baixe o artefato `Spideruniverse-debug-APK`, extraia `app-debug.apk` e instale no Android.

O workflow instala Node.js 24, FFmpeg, JDK 17 e Gradle 8.9; gera os pacotes de cena e áudio, compila os arquivos Vite em `game/out/android`, copia tudo para os assets Android e executa `:app:assembleDebug`.

## Teste offline obrigatório

Depois de instalar o APK, ative o modo avião, feche o aplicativo completamente e abra novamente. Confirme que o mundo 3D aparece, que o personagem se move e balança, que os sons funcionam e que o jogo continua após reiniciar. O projeto só deve ser considerado 100% offline após esse teste em aparelho real.

## Licença e avisos

A licença MIT aplicável ao código original permanece em `game/LICENSE`, conforme sua condição de distribuição. O aviso não aparece na interface do jogo. Veja também `NOTICE.md`.
