# Decisiones abiertas de los socios

Etapa de hardening, 2026-11-13. Son decisiones de producto y de negocio que el informe de auditoría
(sección II) dejó a la vista y que el backend no puede tomar. Cada línea dice qué hay que decidir y
dónde está la contradicción, sin recomendar nada.

1. **Una sola taxonomía pública de evidencia.** Hoy conviven cuatro: la del PRD (hecho, indicio, hipótesis, vínculo débil, `docs/prd.md`), la del contrato (`fact`, `indication`, `hypothesis`, `weak`, `web/js/data.js:49-54`), la de los chequeos (`detected`, `context`, `clear`, `unverified`, `data.js:146-149`) y la del hilo 4/8 (`cards/thread_cards.py:99-102`, donde "weak = timing or pattern").
2. **¿Wallet sí o no?** El PRD excluye conectar wallet; el tokenomics pide firma de wallet, pagos y staking; el ADR 0011 eligió email y quedó reemplazado por el ADR 0022 (wallet primero).
3. **Fee contra costo real.** `docs/tokenomics.md` cobra 20 USD por análisis (10 USD en $THREAD); los números propios dan ~0,003 USD de Helius por caso, o ~0,30–0,52 USD con X (`research/cost-case-0142.md`, `research/phase3-report.md`).
4. **El film $MELANIA.** El mint no es de pump.fun, el vínculo central es cross-chain (fuera del alcance de la v1), la evidencia es de Bubblemaps y del FT, y la cita judicial (SDNY 1:25-cv-03891, Doc 274) no está verificada (`films/melania/data.py`).
5. **El tokenomics.** El hilo 7/8 publica "50 % burn, 50 % rewards" y `docs/tokenomics.md` dice 30 % buyback y rewards, 50 % operación y 20 % research; además, el 38 % para equipo, treasury y backers, las bounties por vínculos y los "reviewers que verifican" piden revisión legal.
6. **Permisos de fuentes.** GoPlus, la cuenta de holders de Jupiter, el Wayback Machine y X están apagados en live hasta tener permiso escrito para este uso (hardening B15; ADR 0019 y 0020); el gateway de Pinata de pump.fun (`IPFS_GATEWAY`) tampoco tiene permiso registrado.
