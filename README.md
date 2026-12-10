# Cume

Corra ou caminhe e suba montanhas, arranha-céus e monumentos famosos. Cada atividade vira altitude na sua jornada: Everest, Burj Khalifa, Torre Eiffel, Pão de Açúcar, Cristo Redentor e mais 22 lugares, todos em 3D.

## Rodar

```bash
npm install
npx expo start
```

Abra no **Expo Go** (iOS ou Android). Tudo funciona no Expo Go, com estas trocas:

| Recurso | Expo Go | Build de desenvolvimento |
| --- | --- | --- |
| Gravar atividade | GPS em primeiro plano ou GPS simulado | GPS em segundo plano |
| Apple Saúde / Health Connect | Treinos de exemplo | Leitura e escrita reais |
| Widget e Live Activity | Desligados | iOS (widget + Dynamic Island) e widget Android |

Para o build completo:

```bash
npx expo run:ios
```

```bash
npx eas-cli@latest build --profile development
```

## Estrutura

- `src/app`: rotas (Expo Router). Abas: Jornada, Atividades, Cumes, Você.
- `src/domain`: regras do jogo (créditos, marcos, sequência, missões, conquistas, recordes).
- `src/three`: modelos 3D procedurais (three.js em expo-gl), sem arquivos de modelo.
- `src/services`: GPS, saúde, importação GPX/TCX, voz, notificações, widgets e Live Activity.
- `src/widgets`: widget da jornada e Live Activity da corrida (expo-widgets).

Os dados ficam só no aparelho (SQLite key-value). Não há conta nem servidor.
