# Spideruniverse — código do jogo

Este diretório contém o jogo 3D e seu pipeline local de empacotamento. O perfil Android compila o jogo uma vez e inclui todos os arquivos gerados dentro do APK. O aplicativo não baixa recursos depois da instalação e não tem permissão Android de Internet.

## Requisitos

- Node.js 24 ou superior;
- npm;
- FFmpeg com suporte a libmp3lame;
- arquivo de personagem principal `out/scans/SpideruniversePlayer.glb`, fornecido/preparado com autorização de uso e redistribuição pelo titular dos modelos.

O modelo Miles Morales está incluído. O empacotador preserva a textura incorporada; na execução, o carregador une as seis malhas skinned e remapeia o esqueleto Mixamo para o rig procedural esperado pelo jogo.

## Gerar recursos locais do jogo

Coloque o modelo em `out/scans/SpideruniversePlayer.glb` e execute:

```sh
npm ci
npm run pack
npm run sound
npm run build -- --mode android
```

A pasta `out/android` contém o jogo pronto para ser copiado para `app/src/main/assets/game` pelo workflow Android. Os recursos de áudio são gerados pelo script local com FFmpeg.

## Conteúdo

- `src/`: motor Three.js, movimento, personagens, cidade, controles e interface.
- `art/` e `data/`: imagens e dados locais do mundo.
- `scripts/`: empacotamento do personagem e geração do áudio.
- `worker/`: código de serviços web do projeto de origem; não é usado pelo perfil Android offline.

O perfil Android desativa salas, presença online, multiplayer, placares remotos, catálogo comunitário e publicação de cursos. As corridas locais, o mapa e os cursos salvos no dispositivo permanecem disponíveis.
