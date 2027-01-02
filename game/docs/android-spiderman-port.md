# Porte Android do SpiderMan Citywide

## Objetivo

Criar um aplicativo Android independente, com a experiência Citywide de `v1shay/SpiderMan`, sem abrir o site remoto. O runtime Godot/WebAssembly e todos os arquivos de cidade são servidos pelo host Android local.

## Fonte fixada para reprodução

- Repositório: https://github.com/v1shay/SpiderMan
- Revisão inicial: `d51ea6d3c40bfc6a7b66c62e45a3d069be7e8ec9`
- Instruções de build: `AGENTS.md`
- Builder: `tools/build.py`
- Verificação: `tools/check.py`
- Exportação: `dist/`

O upstream informa que o primeiro build restaura cerca de 3,2 GB de arquivos binários do repositório público spiderCDN e pode exigir cerca de 7 GB livres durante a geração. Não é uma exportação Android nativa pronta: o repositório contém a árvore de exportação web Godot e não inclui `project.godot`.

## Host Android preparado

O `MainActivity` da branch `android-spiderman-port` mantém o domínio local `https://spideruniverse.local` e agora procura primeiro um payload completo em:

```
<filesDir>/spiderman-dist/
```

Se existir `index.html` nesse diretório, todos os recursos são servidos do armazenamento privado do aplicativo. Caso contrário, o host mantém o fallback existente em `app/src/main/assets/game/`.

Isso permite que o jogo completo seja instalado uma vez no armazenamento privado e executado depois sem conexão. Não há fallback para o site público: links externos continuam bloqueados pelo WebView.

## Processo de construção do payload

Em ambiente Linux/CI com Python 3.10+, Node 20+ e espaço suficiente:

1. Obter a revisão fixada do upstream.
2. Executar `python3 tools/build.py`.
3. Executar `python3 tools/check.py`.
4. Confirmar que `dist/index.html`, os arquivos `boot33-*`, os workers, `data/` e demais recursos referenciados existem.
5. Empacotar a árvore `dist/` sem renomear os arquivos.
6. Instalar a árvore completa em `filesDir/spiderman-dist/` no Android.
7. Abrir o host local e validar inicialização, WebAssembly, workers, streaming da cidade, controles touch, áudio e travessia.

Não se deve copiar somente o HTML: o builder gera arquivos com hash e a cidade depende dos catálogos e dos pacotes binários correspondentes.

## Critérios de validação

- Primeiro arranque com payload completo instalado.
- Modo avião após a instalação: o jogo deve continuar abrindo e atravessando regiões já incluídas no payload.
- Verificar WebGL 2, WebAssembly, workers e memória no WebView da versão Android alvo.
- Testar movimento, salto, balanço, soltura, manobras, trilhos, troca de traje e transições de região.
- Verificar resolução, temperatura, memória e FPS sustentado no aparelho real.
- Comparar a mesma rota e o mesmo traje com a referência web.

## Limitação atual

O host já aceita o payload externo no armazenamento privado, mas este commit **não** gera, transfere nem instala automaticamente os aproximadamente 3,2 GB de fontes/arquivos de construção, nem produz um APK final. O próximo componente necessário é um instalador de payload com manifesto, hashes SHA-256, download retomável, espaço livre verificado, extração segura e troca atômica de versão. O APK só deve ser declarado pronto após o payload ser instalado e os testes acima passarem.

## Licenças e créditos

Preservar `engine/resources/ATTRIBUTION.txt` e os avisos específicos dos recursos. A autorização do usuário para adaptar o código não substitui as licenças e créditos individuais dos modelos, animações, fontes, músicas e outros materiais de terceiros.
