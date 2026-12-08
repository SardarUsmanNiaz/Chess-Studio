# Chess opening names

The five TSV volumes in `source/` come from the [Lichess opening names dataset](https://github.com/lichess-org/chess-openings/tree/48a8c0e733facfdc9a3723fe882e51ec28014074) at revision `48a8c0e733facfdc9a3723fe882e51ec28014074`. The source includes the CC0 1.0 dedication.

Run `node scripts/build-opening-catalog.mjs` to regenerate the five `catalog-*.json` volumes. Each record contains the ECO code, opening name, four-field position, and reference moves in UCI notation.
