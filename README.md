# MATHVERSE AR — Missão 001: Laboratório dos Sólidos de Platão

A Matemática além do papel.

## Executar localmente

Módulos ES exigem servidor HTTP (abrir o arquivo com duplo clique não funciona).

    npm start            # serve em http://localhost:8080
    # ou: python3 -m http.server 8080

O Three.js é carregado da CDN jsDelivr (versão 0.160.0 fixada). É preciso internet na primeira execução.
Para testar no celular, use o IP do computador na mesma rede Wi-Fi.

## Validar a matemática

    npm test             # Node 18+, sem dependências
    # ou abra /tests/index.html no navegador

Rode após qualquer alteração em src/js/geometry, src/js/math ou src/js/data.

## Publicar

Hospedagem estática com HTTPS (GitHub Pages, Netlify, Cloudflare Pages): publique a pasta inteira.
HTTPS é obrigatório para a câmera na Etapa 5.

## Estrutura

- data/catalog.js: coordenadas e metadados dos sólidos
- geometry/: álgebra vetorial e construção de vértices, arestas, faces e adjacência
- math/formulas.js: áreas e volumes
- engine/viewer.js: renderização Three.js
- ui/app.js: interface
- validation/validator.js: testes matemáticos e geométricos
- core/storage.js: progresso local (localStorage), sem envio de dados

## Para adicionar uma nova missão

Crie um novo catálogo e módulos de dados e use os mesmos padrões: dados em data/, regras em módulos puros, testes em validation/.