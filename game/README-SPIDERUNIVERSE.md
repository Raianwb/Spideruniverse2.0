# Spideruniverse — jogo Android offline

Este diretório contém o código-fonte do jogo 3D. O perfil `android` do Vite gera todos os recursos web localmente para serem incluídos em `app/src/main/assets/game`. O aplicativo Android não recebe permissão de Internet e serve os recursos a partir do próprio APK.

## Requisitos para compilar o conteúdo do jogo

- Node.js 24 ou superior e npm;
- FFmpeg com codificação MP3 (libmp3lame);
- modelo principal `models/SpideruniversePlayer.glb`, incluído neste projeto.

O modelo Miles Morales substitui o antigo arquivo de personagem-base. O pipeline combina as seis malhas skinned, remapeia o rig Mixamo e mantém a textura PNG incorporada no GLB. A atribuição e a licença CC BY 4.0 estão em `models/ATTRIBUTION.md`.

Depois de instalar as dependências (`npm ci`), o workflow copia o modelo para `out/scans/SpideruniversePlayer.glb`, executa `npm run pack`, `npm run sound` e `npm run build -- --mode android`. O resultado fica em `out/android`.

O modo multiplayer, salas e consultas de presença foram removidos/desativados. Placar remoto e publicação de cursos também não são usados; o modo individual e registros locais permanecem.


## Recursos de balanço e missão (v0.2)

- **Áudio sintetizado localmente:** os efeitos de disparo/retração de teia, impulso, Web-Zip, impacto, passagem por anéis e vento são gerados pelo Web Audio API. Esses efeitos não exigem downloads de arquivos de áudio. A trilha e a ambiência original continuam usando os recursos já empacotados no projeto.
- **Missão cronometrada:** o percurso padrão `Summit Run` já contém 17 anéis de velocidade, cinco setores, cronômetro, parciais por checkpoint e registro local de recordes. O HUD mostra o tempo, o setor atual e a comparação de parcial.
- **Animação articulada:** o controlador do personagem usa o esqueleto Mixamo remapeado e anima procedimentalmente ombros, braços, cotovelos, punhos, dedos, quadril, joelhos, tornozelos e pés durante o balanço. A pose do corpo é aplicada pelo controlador de movimento, não por deslocamento independente do modelo.

Os efeitos novos são acionados pelos eventos reais de entrada e estado do motor (cast/release, pulo, mergulho, zip, point launch, aterrissagem e checkpoint). A intensidade do vento sintetizado acompanha a velocidade e o estado aéreo.

- **Efeito de mergulho:** um swoosh grave e filtrado é disparado na transição para o Dive; o vento contínuo aumenta com a velocidade e fica mais presente em voo e queda.

## Polimento de animação (v0.3)

- **Inércia secundária aditiva:** uma camada leve segue a pose principal e reage à aceleração vetorial, rotação da câmera/personagem, tensão da teia, mergulho, dash e contato de aterrissagem.
- **Contrarrotação do tronco:** coluna, pescoço e cabeça absorvem parte da aceleração e do giro, com amortecimento independente para reduzir a sensação de pose rígida.
- **Follow-through dos membros:** ombros, braços, antebraços, quadris e joelhos recebem correções pequenas e limitadas; o braço que sustenta a teia fica mais estável que o braço livre.
- **Compatibilidade:** a camada não move o root nem altera o motor de colisão. Ela é aplicada depois da animação principal e da mistura de transições, preservando os sistemas de IK e as poses já existentes.
- **Teste automatizado:** `test/secondary-motion.test.mjs` verifica a resposta da camada e a normalização dos quaternions.

Estas melhorias aproximam a resposta corporal de uma animação de ação cinematográfica, mas não substituem captura de movimento nem clips autorados de Marvel's Spider-Man.
