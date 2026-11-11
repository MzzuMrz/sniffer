# Threadline · lanzamiento y tokenomics

> Estado: borrador de diseño (20/10/2026). Todo lo marcado **[propuesta]** está abierto a cambios; lo marcado **[decidido]** lo definió Thiago.

## 1. Lanzamiento: la semana gratis

- **[decidido]** La primera semana los análisis son gratis.
- **[decidido]** Los análisis entran a una **queue** con cupo, para que no nos exploten la infraestructura.
- **[decidido]** Se analizan **100 tokens gratis en total** (no por día). Después se cobra un fee.

**[propuesta] Cómo funciona la queue**

| Regla | Valor | Por qué |
|---|---|---|
| Cupo gratis | 100 análisis en total durante la semana 1 | es el número anunciado; cuando se llena, la queue cierra aunque no haya terminado la semana |
| Orden | FIFO, con posición visible ("you're #37 in line") | transparencia; la espera es parte del hype |
| Límite por wallet | 1 análisis gratis por wallet | frena que una sola persona se coma el cupo |
| Mint repetido | si alguien pide un mint que ya está en la queue o ya se analizó, recibe el case existente y no gasta cupo | ahorra cupo y fomenta compartir cases |
| Concurrencia | 5 análisis en paralelo como máximo | protege los RPC e indexers |
| Anti-bot | firma de wallet + wallet con al menos 1 tx previa | barato de implementar y corta las wallets vacías |

Cuando se llena el cupo o termina la semana (lo que pase primero), arranca el modelo pago.

## 2. El fee

- **[decidido]** Después de la semana gratis, cada análisis paga un fee.
- **[decidido]** Si se paga con $THREAD, **vale la mitad**.

**[propuesta] Precio**

| Pago con | Precio por análisis |
|---|---|
| SOL o USDC | 20 USD (en SOL al precio del momento) |
| $THREAD | 10 USD en $THREAD (50% off) |

- Un mint ya analizado se re-abre gratis. Lo que se paga es el **rebuild**: el mismo precio, para traer datos frescos.
- El precio en $THREAD se calcula con un TWAP de 30 minutos, para que no se pueda jugar con un pump puntual.

## 3. A dónde va cada fee

**[decidido]** El 30% de cada fee va a un bucket mixto de **buybacks + holder rewards**. Cuánto va a cada lado se define más adelante.
**[propuesta]** El 70% restante.

| Destino | % | Qué hace |
|---|---|---|
| **Buybacks + holder rewards** | 30% | mix a definir: una parte compra $THREAD en el mercado y otra se reparte entre los stakers |
| Operación | 50% | RPC, indexers, servidores, equipo. Cada análisis cuesta plata real |
| Research rewards | 20% | paga las bounties de evidencia verificada (la utilidad "earn") |

**Si pagan con $THREAD:** el pago ya llega en $THREAD, así que no hace falta comprar nada en el mercado.
- El 30% del bucket se usa directo: la parte de "buyback" se quema y la de rewards va al pool de stakers.
- **[propuesta]** El 70% restante va a la treasury, con un lock de 12 meses antes de poder venderse. Así el descuento no se convierte en presión de venta.

### Ejemplo con números redondos

Un mes con 1.000 análisis pagos, mitad en SOL y mitad en $THREAD:

| | 500 en SOL (20 USD) | 500 en $THREAD (10 USD) | Total |
|---|---|---|---|
| Ingreso | 10.000 USD | 5.000 USD | 15.000 USD |
| Buybacks + holder rewards | 3.000 | 1.500 (sin pasar por el mercado) | 4.500 USD |
| Operación | 5.000 | · | 5.000 USD |
| Research rewards | 2.000 | · | 2.000 USD |
| Treasury (lockeado 12 meses) | · | 3.500 | 3.500 USD |

Ojo: con mucho pago en $THREAD, la operación solo se banca con la parte en SOL/USDC. Si más del ~70% paga en token, hay que revisar el precio o el lock de la treasury.

## 4. Supply y allocation

**[propuesta]** Igual que en el hilo (card 6/8):

| Allocation | % | Unlock |
|---|---|---|
| Community + research rewards | 40% | emitido en 48 meses |
| Treasury | 18% | multisig, unlock en 24 meses |
| Core team | 15% | cliff de 12 meses, vest de 36 |
| Liquidity | 12% | en el TGE, LP lockeado 12 meses |
| Ecosystem grants | 10% | por propuesta aprobada |
| Early backers | 5% | cliff de 6 meses, vest de 18 |

- Supply fijo de 1.000.000.000. Se revoca la mint authority después del TGE.

## 5. Utilidad del token

1. **Spend:** paga análisis con 50% off.
2. **Stake:** cobra holder rewards (su parte del 30% de todos los fees) y desbloquea watchlists, alertas y grafos más profundos.
3. **Earn:** cobra bounties por evidencia que los reviewers verifican.

## 6. Preguntas abiertas

- [x] ¿Los 100 gratis son el total o por día? → **en total**.
- [ ] ¿Cómo se reparte el 30% entre buyback y holder rewards? ¿Y lo comprado con el buyback se quema o va al pool?
- [ ] ¿Las holder rewards van solo a quien hace staking (propuesto, evita premiar a LPs y exchanges) o a todos los holders?
- [ ] ¿Las holder rewards se pagan en SOL o en $THREAD?
- [ ] ¿El precio de 20 USD cierra con el costo real de RPC por análisis? Validarlo con el backend.
- [ ] Hay que actualizar la card 7/8 del hilo, que hoy dice "50% burn, 50% rewards".
