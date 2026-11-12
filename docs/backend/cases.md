# Casos de prueba B y C

GRAIN (caso 0142, el fixture) es un caso lleno de señales: un funder común, un cluster, un deployer
con un patrón. Sirve para la pantalla, pero no prueba lo que el motor tiene que hacer cuando las
señales son pocas, cuando las fuentes fallan o cuando los datos se contradicen. Estos dos casos sí.

Están en el formato de `domain-model.md`: direcciones y firmas completas, fechas ISO en UTC, montos
como entero crudo (`raw`) con su activo, evidencia con hash (`key`) y alias por caso. Las direcciones
y firmas son sintéticas (base58 válido, generado con una semilla fija): no son cuentas reales.

Cómo leer los datos:

- `transactions[]`: cada transacción con sus movimientos (`moves`). `fee_lamports` es fee de red más
  rent de las cuentas que crea, y lo paga `fee_payer`. SOL en lamports (9 decimales); tokens con 6.
- `wallets[].external = true`: cuentas cuyo saldo no se sigue (exchanges, curvas, pools, wallets fuera
  de la profundidad del trace), cada una con su razón. Todas las demás arrancan en cero.
- `cutoff`: el corte del armado. Nada puede tener fecha posterior.

`api/src/docs/backend-docs.test.ts` lee los bloques JSON de este archivo y comprueba que cierran:
reproduce las transacciones y falla si una wallet seguida gasta lo que no recibió (fees incluidos), si
su saldo final no coincide con su holding, si un porcentaje no sale de `raw / supply`, si el top 10
no suma lo declarado o si algo está fechado después del corte. También aplica las reglas de evidencia
y las expectativas de cada caso.

## Caso B · SORREL, pocas señales

Un lanzamiento sin nada raro, o casi. El motor tiene que poder decir "no encontré mucho" sin inventar.

- Autoridades revocadas y metadata inmutable, leídas de las cuentas (evidencia `account`, E-07 y E-08).
- El deployer fue fondeado por un retiro de exchange en mayo, 6 SOL (E-01).
- Un lanzamiento previo, PIPIT (junio), que sigue vivo: el deployer conserva todo lo que compró al
  crearlo (3,45 %) y el token vale USD 410K en el corte.
- SORREL se creó el 2026-10-28 con una compra del deployer de 0,5 SOL por 1,7 % (E-03) y migró a
  PumpSwap el 11-02 con el LP quemado (E-04).
- Top 10 sin el pool: 9,8 %, en diez wallets fondeadas desde tres exchanges distintos y en fechas que
  van de agosto a noviembre.
- Una sola coincidencia: los holders 3 y 6 retiraron del mismo exchange con 39 minutos de diferencia.

**El motor concluye:**

- `fact`: el deployer creó SORREL y compró 1,7 % en la creación (E-03).
- `fact`: autoridades vacías y metadata inmutable (E-07, E-08).
- `fact`: un lanzamiento previo, PIPIT, del que el deployer no vendió nada (E-02).
- `fact`: el deployer fue fondeado desde un exchange, con la etiqueta citada a su fuente (E-01).
- `weak`: holders 3 y 6 comparten exchange de origen. Link `shared_service` L-01.
- Gaps: el fondeo del deployer termina en el exchange (G-01); asignaciones fuera de la chain no son
  verificables (G-02).
- Todos los módulos `ready`. Concentración como `context`, no `detected`.

**El motor NO concluye:**

- Ningún grupo ni cluster: el único link es `weak` y el constructor de Group lo rechaza.
- Ningún `indication` ni `hypothesis` de coordinación a partir de un exchange compartido.
- Ningún patrón del deployer: con un solo lanzamiento previo, `deployer.pattern` dice que no hay base
  para describir uno (ver `contract-changes.md`, "deployer.pattern es obligatorio").
- Que el token sea seguro, confiable o "limpio": no hay puntaje propio ni veredicto.
- Que holders 3 y 6 tengan el mismo dueño.

```json
{
  "case": "B",
  "title": "SORREL: few signals",
  "cutoff": "2026-11-10T12:00:00Z",
  "token": {
    "mint": "TujaZpJgF8AS1nSeRdAEFt1AAuyF6psB536B3C2pump",
    "name": "Sorrel",
    "symbol": "SORREL",
    "decimals": 6,
    "supply_raw": "1000000000000000",
    "token_program": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    "launchpad": "pump.fun",
    "created_at": "2026-10-28T15:00:12Z",
    "creator": "VgRH5815nodMcrpwAiyBdGSEY7nBT5wofoKEv3f5SGq",
    "bonding_curve": "4vmF9vys6DRKfCNe7VmNVPtcX1nwPYLT382df55LFErK",
    "migrated_at": "2026-11-02T09:41:05Z",
    "pool": "8Fm36xuArKDmWapB4x1UZZaMZXUzJGfQLTu5dHr5jwqT",
    "lp_burned": true,
    "mint_authority": null,
    "freeze_authority": null,
    "metadata_mutable": false,
    "read_at": "2026-11-10T11:58:00Z",
    "source": "solana-rpc"
  },
  "wallets": [
    {"address":"VgRH5815nodMcrpwAiyBdGSEY7nBT5wofoKEv3f5SGq","roles":["deployer","holder"],"external":false,"labels":[]},
    {"address":"79abvwi2WmAAg3sj4GUVKmoBYEb6A6SMQtALXZjiXL4Y","roles":["holder"],"external":false,"labels":[],"note":"holder 1"},
    {"address":"BHx9Ta1WDeu4D7pvFGaKQiyx6yMzRxi4jiMEGQhDpVZd","roles":["holder"],"external":false,"labels":[],"note":"holder 2"},
    {"address":"5nxUSLAdyPturkjrejPsxcmf83PRy5Vtr8kuP7ToDiP4","roles":["holder"],"external":false,"labels":[],"note":"holder 3"},
    {"address":"9T7wqRp67iZqKpRzrMoAChvaDoRfjxzuQz5Yx4QzosAq","roles":["holder"],"external":false,"labels":[],"note":"holder 4"},
    {"address":"7LEYBjBZL3BDaHAryweKYwQeyg4wVThMnzSYt38JC76Y","roles":["holder"],"external":false,"labels":[],"note":"holder 5"},
    {"address":"6eYv3UgRWu6oQCcJZ42VAFU9Yr2QsGQAc7fNWvARQ11h","roles":["holder"],"external":false,"labels":[],"note":"holder 6"},
    {"address":"Hw8uKp22chFTZD52knkHWg8KXfJL2HxMQPGYxwzdcQUK","roles":["holder"],"external":false,"labels":[],"note":"holder 7"},
    {"address":"HVPNmbbPyB2bJCnHRfRNejUpRUHFMHaEpJksizw1iQLr","roles":["holder"],"external":false,"labels":[],"note":"holder 8"},
    {"address":"4BYiiUjL5u7ywxdJnJMNdgA4hWh2FCDtetaUQ7jmULPU","roles":["holder"],"external":false,"labels":[],"note":"holder 9"},
    {
      "address": "26z8fgihzK75wPpWXBibFbE95HFk3vGREM3yoAirPw46",
      "roles": ["funder","service"],
      "external": true,
      "external_reason": "labeled exchange hot wallet: customers are not visible onchain",
      "labels": [{"label":"Exchange A hot wallet","category":"exchange","label_source":"helius-wallet-identity","read_at":"2026-11-10T11:58:00Z"}]
    },
    {
      "address": "7bvdEr4ANGLwphdzi1ugXAWkqtvMY5tNcJYUcERc867R",
      "roles": ["funder","service"],
      "external": true,
      "external_reason": "labeled exchange hot wallet: customers are not visible onchain",
      "labels": [{"label":"Exchange B hot wallet","category":"exchange","label_source":"helius-wallet-identity","read_at":"2026-11-10T11:58:00Z"}]
    },
    {
      "address": "3EDXqfW4ko8MnrQ8o5MzaVJWwZWVeTngQh4bPXehB3Ah",
      "roles": ["funder","service"],
      "external": true,
      "external_reason": "labeled exchange hot wallet: customers are not visible onchain",
      "labels": [{"label":"Exchange C hot wallet","category":"exchange","label_source":"helius-wallet-identity","read_at":"2026-11-10T11:58:00Z"}]
    },
    {
      "address": "4vmF9vys6DRKfCNe7VmNVPtcX1nwPYLT382df55LFErK",
      "roles": ["program_owned"],
      "external": true,
      "external_reason": "pump.fun bonding curve PDA of SORREL",
      "labels": [{"label":"pump.fun bonding curve (SORREL)","category":"launchpad","label_source":"pump-program-pda","read_at":"2026-11-10T11:58:00Z"}]
    },
    {
      "address": "67GiD8EEjfXLcAxRQUifyXahxuBod9kfkRjN6GdcLoZH",
      "roles": ["program_owned"],
      "external": true,
      "external_reason": "pump.fun bonding curve PDA of PIPIT",
      "labels": [{"label":"pump.fun bonding curve (PIPIT)","category":"launchpad","label_source":"pump-program-pda","read_at":"2026-11-10T11:58:00Z"}]
    },
    {
      "address": "8Fm36xuArKDmWapB4x1UZZaMZXUzJGfQLTu5dHr5jwqT",
      "roles": ["pool"],
      "external": true,
      "external_reason": "PumpSwap pool created by the migration",
      "labels": [{"label":"PumpSwap SORREL/SOL pool","category":"pool","label_source":"pump-migrate-instruction","read_at":"2026-11-10T11:58:00Z"}]
    },
    {
      "address": "67eKu4j1b2aoXmhXAuqFTxJZUeqH2e1GjXiHF7p7aD6k",
      "roles": ["program_owned"],
      "external": true,
      "external_reason": "pump.fun migration signer",
      "labels": [{"label":"pump.fun migration authority","category":"program","label_source":"pump-migrate-instruction","read_at":"2026-11-10T11:58:00Z"}]
    }
  ],
  "transactions": [
    {
      "signature": "FYgvmsMj9NbJVN9oidzQg2JHyR3tcjbH6iybVK7VSvdPpwcTUoKYzwC8q8ZQ3Em9HbPkDBWzxt6TeFzGgvsdYEF",
      "at": "2026-05-02T13:20:44Z",
      "slot": 340592110,
      "kind": "transfer",
      "fee_payer": "26z8fgihzK75wPpWXBibFbE95HFk3vGREM3yoAirPw46",
      "fee_lamports": 105000,
      "moves": [{"from":"26z8fgihzK75wPpWXBibFbE95HFk3vGREM3yoAirPw46","to":"VgRH5815nodMcrpwAiyBdGSEY7nBT5wofoKEv3f5SGq","asset":"SOL","raw":"6000000000"}]
    },
    {
      "signature": "5DEwuafWwcSvtkKiAFytajWgdQUg7GaW5T6XrvH7AnHnykvk8XxUTaUB74FeYz7GyTVLAcT4QJatBYrPW52RPSg8",
      "at": "2026-06-14T18:05:31Z",
      "slot": 349922827,
      "kind": "create",
      "fee_payer": "VgRH5815nodMcrpwAiyBdGSEY7nBT5wofoKEv3f5SGq",
      "fee_lamports": 23600000,
      "moves": [
        {"from":"VgRH5815nodMcrpwAiyBdGSEY7nBT5wofoKEv3f5SGq","to":"67GiD8EEjfXLcAxRQUifyXahxuBod9kfkRjN6GdcLoZH","asset":"SOL","raw":"1000000000"},
        {
          "from": "67GiD8EEjfXLcAxRQUifyXahxuBod9kfkRjN6GdcLoZH",
          "to": "VgRH5815nodMcrpwAiyBdGSEY7nBT5wofoKEv3f5SGq",
          "asset": "cFND28RjmTuQzKCJf5Fw4vwA8ME1Bc1Vnip6e5Gpump",
          "raw": "34500000000000"
        }
      ]
    },
    {
      "signature": "5svSqKfameMV8iRtxQHYydnDkVARnFQsJWcRVrgxFuLsUuupA3o6wugkHjE66m6D3htSQ1pouoWM1zxkSv6UosYo",
      "at": "2026-08-11T11:02:37Z",
      "slot": 362387392,
      "kind": "transfer",
      "fee_payer": "3EDXqfW4ko8MnrQ8o5MzaVJWwZWVeTngQh4bPXehB3Ah",
      "fee_lamports": 105000,
      "moves": [{"from":"3EDXqfW4ko8MnrQ8o5MzaVJWwZWVeTngQh4bPXehB3Ah","to":"9T7wqRp67iZqKpRzrMoAChvaDoRfjxzuQz5Yx4QzosAq","asset":"SOL","raw":"5000000000"}]
    },
    {
      "signature": "329TzfUp3ZgiiNHEVNFqWxzvyqS5j5ivyoYknEZUq8QCTYJbTJYzFGur3okruGX9gnUqQ6bwVX7jSH8C2cAseKQ2",
      "at": "2026-09-30T16:44:51Z",
      "slot": 373238727,
      "kind": "transfer",
      "fee_payer": "3EDXqfW4ko8MnrQ8o5MzaVJWwZWVeTngQh4bPXehB3Ah",
      "fee_lamports": 105000,
      "moves": [{"from":"3EDXqfW4ko8MnrQ8o5MzaVJWwZWVeTngQh4bPXehB3Ah","to":"BHx9Ta1WDeu4D7pvFGaKQiyx6yMzRxi4jiMEGQhDpVZd","asset":"SOL","raw":"3000000000"}]
    },
    {
      "signature": "3QteUrgmBbfVebjYMAG9UQ6smFKsj51Zxf68FmHLfYuSG6eHFAFsewhs2HxdKsPGDYziH9uuZx5VZoB4gpU26Tio",
      "at": "2026-10-12T07:30:00Z",
      "slot": 375747500,
      "kind": "transfer",
      "fee_payer": "3EDXqfW4ko8MnrQ8o5MzaVJWwZWVeTngQh4bPXehB3Ah",
      "fee_lamports": 105000,
      "moves": [{"from":"3EDXqfW4ko8MnrQ8o5MzaVJWwZWVeTngQh4bPXehB3Ah","to":"Hw8uKp22chFTZD52knkHWg8KXfJL2HxMQPGYxwzdcQUK","asset":"SOL","raw":"2500000000"}]
    },
    {
      "signature": "3BBs2KjrpATKXF9wj9rfLLFqMPKdTvA9wi7RgGuckjdgZkuuoFuZjRJ8QSXoEN1VF4jZcJa5oRJdE64Te64rsAh6",
      "at": "2026-10-21T09:12:03Z",
      "slot": 377706807,
      "kind": "transfer",
      "fee_payer": "26z8fgihzK75wPpWXBibFbE95HFk3vGREM3yoAirPw46",
      "fee_lamports": 105000,
      "moves": [{"from":"26z8fgihzK75wPpWXBibFbE95HFk3vGREM3yoAirPw46","to":"79abvwi2WmAAg3sj4GUVKmoBYEb6A6SMQtALXZjiXL4Y","asset":"SOL","raw":"1200000000"}]
    },
    {
      "signature": "GYtUAZB1tft5Ln5zaUiqn8REXNQmTp5dvf876JsSfT1acaP7L1FwDzxYNfbMAYpoxiCQwx8UhbnkYcmNh3BFpkN",
      "at": "2026-10-28T13:05:19Z",
      "slot": 379253797,
      "kind": "transfer",
      "fee_payer": "7bvdEr4ANGLwphdzi1ugXAWkqtvMY5tNcJYUcERc867R",
      "fee_lamports": 105000,
      "moves": [{"from":"7bvdEr4ANGLwphdzi1ugXAWkqtvMY5tNcJYUcERc867R","to":"5nxUSLAdyPturkjrejPsxcmf83PRy5Vtr8kuP7ToDiP4","asset":"SOL","raw":"2000000000"}]
    },
    {
      "signature": "2wVdx8icLYFwwn3361wpSHHR7YZgy9KrGmNB8DGV9wrwGkJhmkoxwVm96LvzEi4tSrxj7mahLMJ43xUo9PBTkpwv",
      "at": "2026-10-28T13:44:02Z",
      "slot": 379259605,
      "kind": "transfer",
      "fee_payer": "7bvdEr4ANGLwphdzi1ugXAWkqtvMY5tNcJYUcERc867R",
      "fee_lamports": 105000,
      "moves": [{"from":"7bvdEr4ANGLwphdzi1ugXAWkqtvMY5tNcJYUcERc867R","to":"6eYv3UgRWu6oQCcJZ42VAFU9Yr2QsGQAc7fNWvARQ11h","asset":"SOL","raw":"1000000000"}]
    },
    {
      "signature": "38ZpJFYsn6W9KjPzJEMhgtooimu17dyXzXieNP3txG7smkQvrUawBhHuMQE5U2qFiNYcWau1jEkqdzQ7rUJ5wk8H",
      "at": "2026-10-28T15:00:12Z",
      "slot": 379271030,
      "kind": "create",
      "fee_payer": "VgRH5815nodMcrpwAiyBdGSEY7nBT5wofoKEv3f5SGq",
      "fee_lamports": 23600000,
      "moves": [
        {"from":"VgRH5815nodMcrpwAiyBdGSEY7nBT5wofoKEv3f5SGq","to":"4vmF9vys6DRKfCNe7VmNVPtcX1nwPYLT382df55LFErK","asset":"SOL","raw":"500000000"},
        {
          "from": "4vmF9vys6DRKfCNe7VmNVPtcX1nwPYLT382df55LFErK",
          "to": "VgRH5815nodMcrpwAiyBdGSEY7nBT5wofoKEv3f5SGq",
          "asset": "TujaZpJgF8AS1nSeRdAEFt1AAuyF6psB536B3C2pump",
          "raw": "17000000000000"
        }
      ]
    },
    {
      "signature": "28r9J7Robqz6t1zfGhu9WzL2dPQ4BM9CmWWh4GjoqGknCSfXaH5RFptvFkRaTBBZSo4a2FnHFBpvMLWQngk7Mky7",
      "at": "2026-10-28T15:03:40Z",
      "slot": 379271550,
      "kind": "swap",
      "fee_payer": "79abvwi2WmAAg3sj4GUVKmoBYEb6A6SMQtALXZjiXL4Y",
      "fee_lamports": 2144280,
      "moves": [
        {"from":"79abvwi2WmAAg3sj4GUVKmoBYEb6A6SMQtALXZjiXL4Y","to":"4vmF9vys6DRKfCNe7VmNVPtcX1nwPYLT382df55LFErK","asset":"SOL","raw":"480000000"},
        {
          "from": "4vmF9vys6DRKfCNe7VmNVPtcX1nwPYLT382df55LFErK",
          "to": "79abvwi2WmAAg3sj4GUVKmoBYEb6A6SMQtALXZjiXL4Y",
          "asset": "TujaZpJgF8AS1nSeRdAEFt1AAuyF6psB536B3C2pump",
          "raw": "15000000000000"
        }
      ]
    },
    {
      "signature": "5pgVkWT3yVSuyBLASL8oqHNmsn3jLAXtneyprYhVSijxJstQEeZ4yGiYUPVhTfWjSeLXyG7GdUzRMXLqByEyyvmT",
      "at": "2026-10-28T15:21:07Z",
      "slot": 379274167,
      "kind": "swap",
      "fee_payer": "BHx9Ta1WDeu4D7pvFGaKQiyx6yMzRxi4jiMEGQhDpVZd",
      "fee_lamports": 2144280,
      "moves": [
        {"from":"BHx9Ta1WDeu4D7pvFGaKQiyx6yMzRxi4jiMEGQhDpVZd","to":"4vmF9vys6DRKfCNe7VmNVPtcX1nwPYLT382df55LFErK","asset":"SOL","raw":"520000000"},
        {
          "from": "4vmF9vys6DRKfCNe7VmNVPtcX1nwPYLT382df55LFErK",
          "to": "BHx9Ta1WDeu4D7pvFGaKQiyx6yMzRxi4jiMEGQhDpVZd",
          "asset": "TujaZpJgF8AS1nSeRdAEFt1AAuyF6psB536B3C2pump",
          "raw": "13000000000000"
        }
      ]
    },
    {
      "signature": "5NLtwB2NYzn55HuGgkUeFkhGhRnib7UWx33mk7A65PxZbYmZFR4WeMG4fjWE4sd5Pxy5aUTTQiTzLUnP8uAeek6W",
      "at": "2026-10-28T16:40:55Z",
      "slot": 379286137,
      "kind": "swap",
      "fee_payer": "5nxUSLAdyPturkjrejPsxcmf83PRy5Vtr8kuP7ToDiP4",
      "fee_lamports": 2144280,
      "moves": [
        {"from":"5nxUSLAdyPturkjrejPsxcmf83PRy5Vtr8kuP7ToDiP4","to":"4vmF9vys6DRKfCNe7VmNVPtcX1nwPYLT382df55LFErK","asset":"SOL","raw":"610000000"},
        {
          "from": "4vmF9vys6DRKfCNe7VmNVPtcX1nwPYLT382df55LFErK",
          "to": "5nxUSLAdyPturkjrejPsxcmf83PRy5Vtr8kuP7ToDiP4",
          "asset": "TujaZpJgF8AS1nSeRdAEFt1AAuyF6psB536B3C2pump",
          "raw": "11000000000000"
        }
      ]
    },
    {
      "signature": "2f66AxupiuszQEYDjtNRE31NoUg3pZH1sFmeK3rTRDTAXxAEBZDKDdgN9mLB9iKWM1aQvrUo2tCKyJvC7MDnXCwP",
      "at": "2026-10-29T08:14:22Z",
      "slot": 379426155,
      "kind": "swap",
      "fee_payer": "9T7wqRp67iZqKpRzrMoAChvaDoRfjxzuQz5Yx4QzosAq",
      "fee_lamports": 2144280,
      "moves": [
        {"from":"9T7wqRp67iZqKpRzrMoAChvaDoRfjxzuQz5Yx4QzosAq","to":"4vmF9vys6DRKfCNe7VmNVPtcX1nwPYLT382df55LFErK","asset":"SOL","raw":"950000000"},
        {
          "from": "4vmF9vys6DRKfCNe7VmNVPtcX1nwPYLT382df55LFErK",
          "to": "9T7wqRp67iZqKpRzrMoAChvaDoRfjxzuQz5Yx4QzosAq",
          "asset": "TujaZpJgF8AS1nSeRdAEFt1AAuyF6psB536B3C2pump",
          "raw": "10000000000000"
        }
      ]
    },
    {
      "signature": "kCxndmKztyfiqukicfzzVc7bMZ9iWWh5VLocQ7xGpP4smX6ZMD76DofmBfsfXLVedgUy7Yi3tG64ypmG2Ygomi1",
      "at": "2026-10-29T19:55:00Z",
      "slot": 379531250,
      "kind": "transfer",
      "fee_payer": "26z8fgihzK75wPpWXBibFbE95HFk3vGREM3yoAirPw46",
      "fee_lamports": 105000,
      "moves": [{"from":"26z8fgihzK75wPpWXBibFbE95HFk3vGREM3yoAirPw46","to":"7LEYBjBZL3BDaHAryweKYwQeyg4wVThMnzSYt38JC76Y","asset":"SOL","raw":"1500000000"}]
    },
    {
      "signature": "4PX4heCJXtRUsNttc9MCdYG4HwenwKpbyfwtVUcwwr1m7Qtwume3SFb4kivGCKDwJYN6192oe3mbf1fGn366EQgX",
      "at": "2026-10-29T20:31:48Z",
      "slot": 379536770,
      "kind": "swap",
      "fee_payer": "7LEYBjBZL3BDaHAryweKYwQeyg4wVThMnzSYt38JC76Y",
      "fee_lamports": 2144280,
      "moves": [
        {"from":"7LEYBjBZL3BDaHAryweKYwQeyg4wVThMnzSYt38JC76Y","to":"4vmF9vys6DRKfCNe7VmNVPtcX1nwPYLT382df55LFErK","asset":"SOL","raw":"1020000000"},
        {
          "from": "4vmF9vys6DRKfCNe7VmNVPtcX1nwPYLT382df55LFErK",
          "to": "7LEYBjBZL3BDaHAryweKYwQeyg4wVThMnzSYt38JC76Y",
          "asset": "TujaZpJgF8AS1nSeRdAEFt1AAuyF6psB536B3C2pump",
          "raw": "9000000000000"
        }
      ]
    },
    {
      "signature": "4mp1yyJQjL7RC8LcFK83rCx3uwsJWtXJ7FvkyH8ZCLBWiTMWFV39gPTCu7cZCZEj3MTkD2VrqCr79tFL37kgA56R",
      "at": "2026-10-30T10:02:13Z",
      "slot": 379658332,
      "kind": "swap",
      "fee_payer": "6eYv3UgRWu6oQCcJZ42VAFU9Yr2QsGQAc7fNWvARQ11h",
      "fee_lamports": 2144280,
      "moves": [
        {"from":"6eYv3UgRWu6oQCcJZ42VAFU9Yr2QsGQAc7fNWvARQ11h","to":"4vmF9vys6DRKfCNe7VmNVPtcX1nwPYLT382df55LFErK","asset":"SOL","raw":"970000000"},
        {
          "from": "4vmF9vys6DRKfCNe7VmNVPtcX1nwPYLT382df55LFErK",
          "to": "6eYv3UgRWu6oQCcJZ42VAFU9Yr2QsGQAc7fNWvARQ11h",
          "asset": "TujaZpJgF8AS1nSeRdAEFt1AAuyF6psB536B3C2pump",
          "raw": "8000000000000"
        }
      ]
    },
    {
      "signature": "2o54f4hrThQK7V3Vj3VBitq4bHRXBBnWEhxe81DrHnBHYZRHDh6EpDiq7Yy3QZQEZfgbnyBSetR7n77UnCPr2zjf",
      "at": "2026-11-01T22:10:45Z",
      "slot": 380199612,
      "kind": "transfer",
      "fee_payer": "26z8fgihzK75wPpWXBibFbE95HFk3vGREM3yoAirPw46",
      "fee_lamports": 105000,
      "moves": [{"from":"26z8fgihzK75wPpWXBibFbE95HFk3vGREM3yoAirPw46","to":"HVPNmbbPyB2bJCnHRfRNejUpRUHFMHaEpJksizw1iQLr","asset":"SOL","raw":"2000000000"}]
    },
    {
      "signature": "5QDDuNGp3VR5atw9G8XYCwAZwMaFweZJ4vmiFLqvM3R8HEBm4oLTTVGZGSmiFcCbzc5GfQBZTGS6BCPfhmgoPpUA",
      "at": "2026-11-02T09:41:05Z",
      "slot": 380303162,
      "kind": "migrate",
      "fee_payer": "67eKu4j1b2aoXmhXAuqFTxJZUeqH2e1GjXiHF7p7aD6k",
      "fee_lamports": 105000,
      "moves": [
        {"from":"4vmF9vys6DRKfCNe7VmNVPtcX1nwPYLT382df55LFErK","to":"8Fm36xuArKDmWapB4x1UZZaMZXUzJGfQLTu5dHr5jwqT","asset":"SOL","raw":"84990000000"},
        {
          "from": "4vmF9vys6DRKfCNe7VmNVPtcX1nwPYLT382df55LFErK",
          "to": "8Fm36xuArKDmWapB4x1UZZaMZXUzJGfQLTu5dHr5jwqT",
          "asset": "TujaZpJgF8AS1nSeRdAEFt1AAuyF6psB536B3C2pump",
          "raw": "206900000000000"
        }
      ]
    },
    {
      "signature": "3nR8DTkUgijLnUFte4Bd3mCmuBZsu8NoNv5SAu8h5kQxLTLRMFmA59vD14WgGFSvqjWysPB7RFm7v7SfCqxNuhBr",
      "at": "2026-11-03T14:22:09Z",
      "slot": 380561322,
      "kind": "swap",
      "fee_payer": "Hw8uKp22chFTZD52knkHWg8KXfJL2HxMQPGYxwzdcQUK",
      "fee_lamports": 2144280,
      "moves": [
        {"from":"Hw8uKp22chFTZD52knkHWg8KXfJL2HxMQPGYxwzdcQUK","to":"8Fm36xuArKDmWapB4x1UZZaMZXUzJGfQLTu5dHr5jwqT","asset":"SOL","raw":"2100000000"},
        {
          "from": "8Fm36xuArKDmWapB4x1UZZaMZXUzJGfQLTu5dHr5jwqT",
          "to": "Hw8uKp22chFTZD52knkHWg8KXfJL2HxMQPGYxwzdcQUK",
          "asset": "TujaZpJgF8AS1nSeRdAEFt1AAuyF6psB536B3C2pump",
          "raw": "6000000000000"
        }
      ]
    },
    {
      "signature": "4SuPfjxqW4A6rMmBymFWhVWnueqsW3h247uQpDKV5o4jbu5HMMVYUewxtn5iQqm8awDPbGJMBxDUzBB6irCeUd47",
      "at": "2026-11-04T09:05:31Z",
      "slot": 380729827,
      "kind": "swap",
      "fee_payer": "HVPNmbbPyB2bJCnHRfRNejUpRUHFMHaEpJksizw1iQLr",
      "fee_lamports": 2144280,
      "moves": [
        {"from":"HVPNmbbPyB2bJCnHRfRNejUpRUHFMHaEpJksizw1iQLr","to":"8Fm36xuArKDmWapB4x1UZZaMZXUzJGfQLTu5dHr5jwqT","asset":"SOL","raw":"1850000000"},
        {
          "from": "8Fm36xuArKDmWapB4x1UZZaMZXUzJGfQLTu5dHr5jwqT",
          "to": "HVPNmbbPyB2bJCnHRfRNejUpRUHFMHaEpJksizw1iQLr",
          "asset": "TujaZpJgF8AS1nSeRdAEFt1AAuyF6psB536B3C2pump",
          "raw": "5000000000000"
        }
      ]
    },
    {
      "signature": "5hzMQRJPjTLFrumX5owfCjHtogZyFb5jGKHaevUcN5q1UCndn4Dr5UCCNYMgDg83TRRn5aEZ2S53XNb1AYPjHrFG",
      "at": "2026-11-05T12:00:12Z",
      "slot": 380972030,
      "kind": "transfer",
      "fee_payer": "7bvdEr4ANGLwphdzi1ugXAWkqtvMY5tNcJYUcERc867R",
      "fee_lamports": 105000,
      "moves": [{"from":"7bvdEr4ANGLwphdzi1ugXAWkqtvMY5tNcJYUcERc867R","to":"4BYiiUjL5u7ywxdJnJMNdgA4hWh2FCDtetaUQ7jmULPU","asset":"SOL","raw":"1600000000"}]
    },
    {
      "signature": "2rx5EGBvR7HCcFxEzGohK1JcWZRBoTizJzqdR7SMTcXJDH8qAVJJ6RCRoYyADiiE3m2ePErxnWPMMZpeMXHEnD2z",
      "at": "2026-11-06T17:45:20Z",
      "slot": 381239800,
      "kind": "swap",
      "fee_payer": "4BYiiUjL5u7ywxdJnJMNdgA4hWh2FCDtetaUQ7jmULPU",
      "fee_lamports": 2144280,
      "moves": [
        {"from":"4BYiiUjL5u7ywxdJnJMNdgA4hWh2FCDtetaUQ7jmULPU","to":"8Fm36xuArKDmWapB4x1UZZaMZXUzJGfQLTu5dHr5jwqT","asset":"SOL","raw":"1400000000"},
        {
          "from": "8Fm36xuArKDmWapB4x1UZZaMZXUzJGfQLTu5dHr5jwqT",
          "to": "4BYiiUjL5u7ywxdJnJMNdgA4hWh2FCDtetaUQ7jmULPU",
          "asset": "TujaZpJgF8AS1nSeRdAEFt1AAuyF6psB536B3C2pump",
          "raw": "4000000000000"
        }
      ]
    }
  ],
  "evidence": [
    {
      "alias": "E-01",
      "key": "sha256:34dc74a5fb3b142f0063ac562e722f5557ca214120d21a9c30a8a9ea202cc61e",
      "kind": "tx",
      "at": "2026-05-02T13:20:44Z",
      "summary": "Exchange A hot wallet -> deployer · 6.00 SOL",
      "signatures": ["FYgvmsMj9NbJVN9oidzQg2JHyR3tcjbH6iybVK7VSvdPpwcTUoKYzwC8q8ZQ3Em9HbPkDBWzxt6TeFzGgvsdYEF"],
      "source": "helius-rpc",
      "read_at": "2026-11-10T11:58:00Z"
    },
    {
      "alias": "E-02",
      "key": "sha256:da53c4e3f22f21afb79c222963a02bb838ab0f1172d71d6032a3117c236a08d9",
      "kind": "tx",
      "at": "2026-06-14T18:05:31Z",
      "summary": "pump.fun create of PIPIT, creator = deployer, dev buy 1.00 SOL",
      "signatures": ["5DEwuafWwcSvtkKiAFytajWgdQUg7GaW5T6XrvH7AnHnykvk8XxUTaUB74FeYz7GyTVLAcT4QJatBYrPW52RPSg8"],
      "source": "helius-rpc",
      "read_at": "2026-11-10T11:58:00Z"
    },
    {
      "alias": "E-03",
      "key": "sha256:ccc84d79f3117552cb7fd3fcde8897a0342e4bb2535eb797e249e1b7ffac1049",
      "kind": "tx",
      "at": "2026-10-28T15:00:12Z",
      "summary": "pump.fun create of SORREL, creator = deployer, dev buy 0.50 SOL for 1.7%",
      "signatures": ["38ZpJFYsn6W9KjPzJEMhgtooimu17dyXzXieNP3txG7smkQvrUawBhHuMQE5U2qFiNYcWau1jEkqdzQ7rUJ5wk8H"],
      "source": "helius-rpc",
      "read_at": "2026-11-10T11:58:00Z"
    },
    {
      "alias": "E-04",
      "key": "sha256:9e11ecc74ba87cc17f6e2e5207ec7ccd597019744916c0d7a3ec363dbaba673d",
      "kind": "tx",
      "at": "2026-11-02T09:41:05Z",
      "summary": "migration to PumpSwap, LP burned",
      "signatures": ["5QDDuNGp3VR5atw9G8XYCwAZwMaFweZJ4vmiFLqvM3R8HEBm4oLTTVGZGSmiFcCbzc5GfQBZTGS6BCPfhmgoPpUA"],
      "source": "helius-rpc",
      "read_at": "2026-11-10T11:58:00Z"
    },
    {
      "alias": "E-05",
      "key": "sha256:3e5148c4825503496ce2bf8f6efe058cee1c556c298fcb87da535b0699d3d6b2",
      "kind": "tx",
      "at": "2026-10-28T13:05:19Z",
      "summary": "Exchange B hot wallet -> holder 3 · 2.00 SOL",
      "signatures": ["GYtUAZB1tft5Ln5zaUiqn8REXNQmTp5dvf876JsSfT1acaP7L1FwDzxYNfbMAYpoxiCQwx8UhbnkYcmNh3BFpkN"],
      "source": "helius-rpc",
      "read_at": "2026-11-10T11:58:00Z"
    },
    {
      "alias": "E-06",
      "key": "sha256:57d2fd4a0059443879d855aeeab12fbb4e5aa0f6e0fe0782cb16eac651a28133",
      "kind": "tx",
      "at": "2026-10-28T13:44:02Z",
      "summary": "Exchange B hot wallet -> holder 6 · 1.00 SOL",
      "signatures": ["2wVdx8icLYFwwn3361wpSHHR7YZgy9KrGmNB8DGV9wrwGkJhmkoxwVm96LvzEi4tSrxj7mahLMJ43xUo9PBTkpwv"],
      "source": "helius-rpc",
      "read_at": "2026-11-10T11:58:00Z"
    },
    {
      "alias": "E-07",
      "key": "sha256:02fb76646a4151384ec21ee903345306318a215a4b121e9e916245f638825ad2",
      "kind": "account",
      "at": "2026-11-10T11:58:00Z",
      "summary": "mint account: mint_authority = none, freeze_authority = none",
      "account": "TujaZpJgF8AS1nSeRdAEFt1AAuyF6psB536B3C2pump",
      "slot": 382051700,
      "source": "solana-rpc",
      "read_at": "2026-11-10T11:58:00Z"
    },
    {
      "alias": "E-08",
      "key": "sha256:a6d5311e43fbdf2496749713fdf541c56fef6a8861727094f1ec464ec0c6d3f5",
      "kind": "account",
      "at": "2026-11-10T11:58:00Z",
      "summary": "metadata account: is_mutable = false",
      "account": "2mJWi98zhTGqPe9Ua8EhfBhCeTfnMYkmFJkZp8BUrHpv",
      "slot": 382051700,
      "source": "solana-rpc",
      "read_at": "2026-11-10T11:58:00Z"
    }
  ],
  "holdings": [
    {"owner":"8Fm36xuArKDmWapB4x1UZZaMZXUzJGfQLTu5dHr5jwqT","raw":"206900000000000","pct":20.69,"known":true,"read_at":"2026-11-10T11:58:00Z"},
    {"owner":"VgRH5815nodMcrpwAiyBdGSEY7nBT5wofoKEv3f5SGq","raw":"17000000000000","pct":1.7,"known":false,"read_at":"2026-11-10T11:58:00Z"},
    {"owner":"79abvwi2WmAAg3sj4GUVKmoBYEb6A6SMQtALXZjiXL4Y","raw":"15000000000000","pct":1.5,"known":false,"read_at":"2026-11-10T11:58:00Z"},
    {"owner":"BHx9Ta1WDeu4D7pvFGaKQiyx6yMzRxi4jiMEGQhDpVZd","raw":"13000000000000","pct":1.3,"known":false,"read_at":"2026-11-10T11:58:00Z"},
    {"owner":"5nxUSLAdyPturkjrejPsxcmf83PRy5Vtr8kuP7ToDiP4","raw":"11000000000000","pct":1.1,"known":false,"read_at":"2026-11-10T11:58:00Z"},
    {"owner":"9T7wqRp67iZqKpRzrMoAChvaDoRfjxzuQz5Yx4QzosAq","raw":"10000000000000","pct":1,"known":false,"read_at":"2026-11-10T11:58:00Z"},
    {"owner":"7LEYBjBZL3BDaHAryweKYwQeyg4wVThMnzSYt38JC76Y","raw":"9000000000000","pct":0.9,"known":false,"read_at":"2026-11-10T11:58:00Z"},
    {"owner":"6eYv3UgRWu6oQCcJZ42VAFU9Yr2QsGQAc7fNWvARQ11h","raw":"8000000000000","pct":0.8,"known":false,"read_at":"2026-11-10T11:58:00Z"},
    {"owner":"Hw8uKp22chFTZD52knkHWg8KXfJL2HxMQPGYxwzdcQUK","raw":"6000000000000","pct":0.6,"known":false,"read_at":"2026-11-10T11:58:00Z"},
    {"owner":"HVPNmbbPyB2bJCnHRfRNejUpRUHFMHaEpJksizw1iQLr","raw":"5000000000000","pct":0.5,"known":false,"read_at":"2026-11-10T11:58:00Z"},
    {"owner":"4BYiiUjL5u7ywxdJnJMNdgA4hWh2FCDtetaUQ7jmULPU","raw":"4000000000000","pct":0.4,"known":false,"read_at":"2026-11-10T11:58:00Z"}
  ],
  "top10_pct_excluding_known": 9.8,
  "other_launches": [
    {
      "mint": "cFND28RjmTuQzKCJf5Fw4vwA8ME1Bc1Vnip6e5Gpump",
      "symbol": "PIPIT",
      "created_at": "2026-06-14T18:05:31Z",
      "evidence": "E-02",
      "dev_bought_raw": "34500000000000",
      "dev_holds_raw": "34500000000000",
      "market_cap_usd": {"value":"410200.00","source":"market-aggregator","read_at":"2026-11-10T11:58:00Z"}
    }
  ],
  "market": [
    {"field":"market_cap_usd","value":"212400.00","source":"market-aggregator","read_at":"2026-11-10T11:58:00Z"},
    {"field":"holder_count","value":"1342","source":"helius-das","read_at":"2026-11-10T11:58:00Z"}
  ],
  "checks": [
    {
      "check": "mint_authority",
      "state": "clear",
      "observed": {"mint_authority":null},
      "evidence": ["E-07"],
      "source": "solana-rpc getAccountInfo(mint)",
      "read_at": "2026-11-10T11:58:00Z"
    },
    {
      "check": "freeze_authority",
      "state": "clear",
      "observed": {"freeze_authority":null},
      "evidence": ["E-07"],
      "source": "solana-rpc getAccountInfo(mint)",
      "read_at": "2026-11-10T11:58:00Z"
    },
    {
      "check": "metadata_mutable",
      "state": "clear",
      "observed": {"is_mutable":false},
      "evidence": ["E-08"],
      "source": "solana-rpc getAccountInfo(metadata)",
      "read_at": "2026-11-10T11:58:00Z"
    },
    {
      "check": "holder_concentration",
      "state": "context",
      "observed": {"top10_pct_excluding_known":9.8},
      "source": "holdings read",
      "read_at": "2026-11-10T11:58:00Z"
    },
    {"check":"liquidity","state":"context","observed":{"lp_burned":true},"evidence":["E-04"],"source":"migration tx","read_at":"2026-11-10T11:58:00Z"},
    {"check":"offchain_allocations","state":"unverified","observed":{},"gap":"G-02","source":"no source available","read_at":"2026-11-10T11:58:00Z"}
  ],
  "links": [
    {
      "id": "L-01",
      "from": "5nxUSLAdyPturkjrejPsxcmf83PRy5Vtr8kuP7ToDiP4",
      "to": "6eYv3UgRWu6oQCcJZ42VAFU9Yr2QsGQAc7fNWvARQ11h",
      "type": "shared_service",
      "level": "weak",
      "evidence": ["E-05","E-06"],
      "reason": "Both were funded by withdrawals from Exchange B hot wallet, 39 minutes apart on 10-28.",
      "caveat": "Exchange withdrawals are shared by thousands of users. Shown as a weak link; not counted in any group."
    }
  ],
  "groups": [],
  "findings": [
    {
      "id": "F-01",
      "module": "overview",
      "level": "fact",
      "text": "The deployer created SORREL and bought 1.7% of supply in the creation transaction.",
      "evidence": ["E-03"]
    },
    {
      "id": "F-02",
      "module": "security",
      "level": "fact",
      "text": "Mint and freeze authorities are empty and metadata is immutable, read from the mint and metadata accounts.",
      "evidence": ["E-07","E-08"]
    },
    {
      "id": "F-03",
      "module": "deployer",
      "level": "fact",
      "text": "The deployer has one earlier launch, PIPIT, and still holds the 3.45% it bought at creation.",
      "evidence": ["E-02"]
    },
    {
      "id": "F-04",
      "module": "funding",
      "level": "fact",
      "text": "The deployer was funded by a withdrawal from Exchange A hot wallet (label per Helius identity).",
      "evidence": ["E-01"]
    },
    {
      "id": "F-05",
      "module": "holders",
      "level": "weak",
      "text": "Holders 3 and 6 were funded by the same exchange hot wallet 39 minutes apart.",
      "evidence": ["E-05","E-06"]
    }
  ],
  "gaps": [
    {
      "id": "G-01",
      "module": "funding",
      "kind": "trace_end",
      "tag": "trace",
      "text": "The deployer's funding ends at Exchange A hot wallet: the exchange customer is not visible onchain.",
      "evidence": ["E-01"]
    },
    {"id":"G-02","module":"security","kind":"unverifiable","tag":"off-chain","text":"Any team allocation outside the token's own wallets."}
  ],
  "modules": {
    "overview": "ready",
    "holders": "ready",
    "security": "ready",
    "deployer": "ready",
    "funding": "ready",
    "social": "ready",
    "summary": "ready",
    "watchlists": "ready",
    "cases": "ready"
  }
}
```

## Caso C · QUILL, incompleto y contradictorio

Un caso donde casi todo sale a medias. El motor tiene que armarlo igual, con cada falla visible y sin
afirmar más de lo que leyó.

- **Un trace que se corta en una wallet sin SOL entrante.** El deployer recibió 9 SOL de la wallet X
  34 minutos antes del create (E-03). X nunca recibió SOL por transferencia (`funded-by` de Helius
  respondería 404): su SOL sale de vender 48M de TOKO, otro token, en un pool (E-02), y esos TOKO se
  los mandó la wallet Z, que además pagó las fees de las dos transacciones de X (E-01). Seguir de
  dónde sacó Z los TOKO queda fuera de la profundidad del trace (G-01).
- **Una fuente social que no responde.** La API de X contestó 429 en todos los reintentos (G-02):
  sin historial de perfil ni menciones del mint. El módulo social queda `partial`.
- **Un chequeo de seguridad que falla.** La lectura de la cuenta de metadata falló (HTTP 429 después
  de tres reintentos), así que la mutabilidad queda `unverified` con su gap (G-04), no `clear`. El
  puntaje de terceros no respondió (G-05) y no se muestra ninguno.
- **Una publicación inaccesible.** El post del 11-06 ("stealth launch. dev bought nothing.") tiene
  captura en Wayback (S-01), pero el 11-11 su URL responde "This post is unavailable". No hubo evento
  `post.delete` (no había suscripción activa), así que no se puede afirmar que se borró: puede ser una
  cuenta protegida o un post retenido (G-03).
- **Fondeo desde un exchange que queda weak.** K1, K2 y K3 recibieron SOL del mismo hot wallet en
  cuatro minutos y compraron 11,2 % en un minuto. Es lo más parecido a un cluster del caso, y aun así
  el único sustento es un servicio compartido: links L-02 y L-03 `weak`, ningún grupo.
- **Fuentes que se contradicen.** Ese hot wallet es "exchange" para Helius y "market maker" para
  InsightX (G-07); la cantidad de holders es 1.204 en Helius DAS y 1.177 en el agregador (G-06). Se
  guardan y se muestran las dos versiones con su fuente.

**El motor concluye:**

- `fact`: el deployer creó QUILL y compró 6,1 % en la creación (E-04).
- `fact`: los 9 SOL que X le mandó al deployer salen de vender TOKO que X recibió de Z (E-01, E-02,
  E-03). Link `funding` X → deployer, nivel `fact`, con el caveat de fondeo.
- `hypothesis`: Z está vinculada al deployer más allá de esta cadena; se confirmaría con el origen de
  los TOKO de Z o una transferencia directa Z ↔ deployer (G-01).
- `fact`: seis minutos después del create, la cuenta vinculada publicó que el dev no compró nada; el
  create incluye una compra de 2 SOL (S-01, E-04). Se muestran lado a lado, sin calificar.
- `weak`: K1, K2 y K3 comparten exchange de origen y timing.
- Módulos `security`, `funding` y `social` en `partial`, cada uno con sus gaps. El caso no falla.

**El motor NO concluye:**

- Que X se fondeó sola, que es el origen de los fondos o que "no tiene fondeo": el trace se corta y
  se dice dónde.
- Que Z controla al deployer, ni que Z fondeó al deployer, como hecho.
- Que el post se borró: `gone` no se marca y ningún texto usa "deleted".
- Que la metadata es inmutable, ni ningún puntaje: el chequeo que no corrió queda `unverified`.
- Que K1, K2 y K3 forman un grupo o tienen el mismo dueño.
- Una sola cantidad de holders o una sola etiqueta para el hot wallet elegida en silencio.

```json
{
  "case": "C",
  "title": "QUILL: incomplete and contradictory",
  "cutoff": "2026-11-11T09:00:00Z",
  "token": {
    "mint": "UQCVNg1ZFBdPiUDPmaa8Aw6YeDQi47VTAuL7APqpump",
    "name": "Quill",
    "symbol": "QUILL",
    "decimals": 6,
    "supply_raw": "1000000000000000",
    "token_program": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    "launchpad": "pump.fun",
    "created_at": "2026-11-06T20:14:09Z",
    "creator": "A3KMhzhWsHQK92MvL6NZ5nmwiwdNZehhoLL3PQm74A79",
    "bonding_curve": "6nATSUfLYBkka7c2YAGTQBdynxSD6TLQzEXWc8jFvvcS",
    "migrated_at": null,
    "pool": null,
    "lp_burned": null,
    "mint_authority": null,
    "freeze_authority": null,
    "metadata_mutable": null,
    "read_at": "2026-11-11T08:40:00Z",
    "source": "solana-rpc"
  },
  "wallets": [
    {"address":"A3KMhzhWsHQK92MvL6NZ5nmwiwdNZehhoLL3PQm74A79","roles":["deployer","holder"],"external":false,"labels":[]},
    {
      "address": "8PnbpYvcQvmQ6kNQTYCKxJ9o3jgf8i1veFN6V7NHDRmC",
      "roles": ["funder"],
      "external": false,
      "labels": [],
      "note": "wallet X: no incoming SOL transfer"
    },
    {
      "address": "AEds1ecBDSPPULwK5X4zv3eLuukZzb6H15uoT3gp7x2Q",
      "roles": ["funder"],
      "external": true,
      "external_reason": "beyond the trace depth: its TOKO is not followed (gap G-01)",
      "labels": []
    },
    {
      "address": "EBPrCHLDJRTKqNgPqDnZkKXVXcu9fx6tjwZHq3vLiZ66",
      "roles": ["funder","service"],
      "external": true,
      "external_reason": "labeled exchange hot wallet: customers are not visible onchain",
      "labels": [
        {"label":"Exchange D hot wallet","category":"exchange","label_source":"helius-wallet-identity","read_at":"2026-11-11T08:40:00Z"},
        {"label":"Market maker","category":"market_maker","label_source":"insightx-labels","read_at":"2026-11-11T08:40:00Z"}
      ]
    },
    {"address":"6pYeeoNs3aPPJSh14Zo3Y9TZ9hEnuoQ1CP1qoETFigor","roles":["holder"],"external":false,"labels":[],"note":"buyer K1"},
    {"address":"A11rt8oDe85DGBDkLU2PVPzEebuXaovtg1821PTmZnN9","roles":["holder"],"external":false,"labels":[],"note":"buyer K2"},
    {"address":"3sMK8dR9cX1zKqWHKXTat7Z4mEj6khMjKQZzAYM5EXcp","roles":["holder"],"external":false,"labels":[],"note":"buyer K3"},
    {"address":"3ojKJsH7A4EPttLHakMj8HmaqDDA2Ky6vE5RiabEmsPd","roles":["holder"],"external":false,"labels":[],"note":"holder R1"},
    {"address":"5TN7TQpQiabLLPQY5D3tNeuXKtUu3MTxS79VuqTwv9Y9","roles":["holder"],"external":false,"labels":[],"note":"holder R2"},
    {"address":"6G3g9jx4NX8VuyX2qh2ScKFFBNUzhzih7d8AyFehadj2","roles":["holder"],"external":false,"labels":[],"note":"holder R3"},
    {"address":"937ZRwJbpM9Ja7ocDrvCMpk8j1z4sADGrXrj318KeMjC","roles":["holder"],"external":false,"labels":[],"note":"holder R4"},
    {
      "address": "9fG3Pfw2yoQ2qkidTsjhb9aFK5qLyQz4ckvBW9dgkYsj",
      "roles": ["funder"],
      "external": true,
      "external_reason": "funder of R1, not followed: R1 has no link to the case",
      "labels": []
    },
    {
      "address": "4kaFEarrPJ7H2nT3CokxqW4KmjU2JBrTYHcHXteTK3U1",
      "roles": ["funder"],
      "external": true,
      "external_reason": "funder of R2, not followed: R2 has no link to the case",
      "labels": []
    },
    {
      "address": "9FYQdv8Te9PUm2i4WTZwFxkedfr6rw4dEpAzmbqofsjF",
      "roles": ["funder"],
      "external": true,
      "external_reason": "funder of R3, not followed: R3 has no link to the case",
      "labels": []
    },
    {
      "address": "8fRGJigQKdML9W3XcMgH3dPdFppiq9JVdot1wK14CY6",
      "roles": ["funder"],
      "external": true,
      "external_reason": "funder of R4, not followed: R4 has no link to the case",
      "labels": []
    },
    {
      "address": "6nATSUfLYBkka7c2YAGTQBdynxSD6TLQzEXWc8jFvvcS",
      "roles": ["program_owned"],
      "external": true,
      "external_reason": "pump.fun bonding curve PDA of QUILL",
      "labels": [{"label":"pump.fun bonding curve (QUILL)","category":"launchpad","label_source":"pump-program-pda","read_at":"2026-11-11T08:40:00Z"}]
    },
    {
      "address": "CRQ1RNUF4xZ2PxJMZN2xuwtCWyiCtWsyLVe9sNj5zym7",
      "roles": ["pool"],
      "external": true,
      "external_reason": "PumpSwap pool of another token (TOKO)",
      "labels": [{"label":"PumpSwap TOKO/SOL pool","category":"pool","label_source":"pump-amm-pool-account","read_at":"2026-11-11T08:40:00Z"}]
    }
  ],
  "transactions": [
    {
      "signature": "2Hiq1VUDDJqh4RYC5wEy9pqNVHjxD9zXQPbEK8rL6GcCE3zpxGsa4aZzabWqydjqGzcFHLKvNXwg16u2Z9kCYcsf",
      "at": "2026-09-14T06:05:59Z",
      "slot": 369686897,
      "kind": "transfer",
      "fee_payer": "9FYQdv8Te9PUm2i4WTZwFxkedfr6rw4dEpAzmbqofsjF",
      "fee_lamports": 105000,
      "moves": [{"from":"9FYQdv8Te9PUm2i4WTZwFxkedfr6rw4dEpAzmbqofsjF","to":"6G3g9jx4NX8VuyX2qh2ScKFFBNUzhzih7d8AyFehadj2","asset":"SOL","raw":"6000000000"}]
    },
    {
      "signature": "4a21kBLK1RcDKRwcPEpXSnEP7XtxfAUjcX1a2KKd9nrc5N2uFh9SyDteJKyN1kcb2fTDoecbg9fUGWfSWS2aJpQs",
      "at": "2026-10-02T10:11:12Z",
      "slot": 373611680,
      "kind": "transfer",
      "fee_payer": "9fG3Pfw2yoQ2qkidTsjhb9aFK5qLyQz4ckvBW9dgkYsj",
      "fee_lamports": 105000,
      "moves": [{"from":"9fG3Pfw2yoQ2qkidTsjhb9aFK5qLyQz4ckvBW9dgkYsj","to":"3ojKJsH7A4EPttLHakMj8HmaqDDA2Ky6vE5RiabEmsPd","asset":"SOL","raw":"4000000000"}]
    },
    {
      "signature": "3qWp1vZJXCoAvXr3uayK9My1jkbscHXM5GB5MVBgMkPCDcsCqSogsBgfJSU2cegTJp3LAscqAwVqgGmarPhaifvZ",
      "at": "2026-11-01T18:20:33Z",
      "slot": 380165082,
      "kind": "transfer",
      "fee_payer": "4kaFEarrPJ7H2nT3CokxqW4KmjU2JBrTYHcHXteTK3U1",
      "fee_lamports": 105000,
      "moves": [{"from":"4kaFEarrPJ7H2nT3CokxqW4KmjU2JBrTYHcHXteTK3U1","to":"5TN7TQpQiabLLPQY5D3tNeuXKtUu3MTxS79VuqTwv9Y9","asset":"SOL","raw":"3000000000"}]
    },
    {
      "signature": "58jG7ez5uZKRR7QBrhLAkUZMM8TBfn2AoPbFzpywLWsMxoMJekw8Li17GVttg5iu2Wfpe1MuV5EA9yS9R6tqGFa3",
      "at": "2026-11-04T07:30:18Z",
      "slot": 380715545,
      "kind": "transfer",
      "fee_payer": "AEds1ecBDSPPULwK5X4zv3eLuukZzb6H15uoT3gp7x2Q",
      "fee_lamports": 2144280,
      "moves": [
        {
          "from": "AEds1ecBDSPPULwK5X4zv3eLuukZzb6H15uoT3gp7x2Q",
          "to": "8PnbpYvcQvmQ6kNQTYCKxJ9o3jgf8i1veFN6V7NHDRmC",
          "asset": "8EmPfBoLx2nrQkkNPJLiR52VWc3k5HNo7dmEcR4pump",
          "raw": "48000000000000"
        }
      ]
    },
    {
      "signature": "5bHpucgNNjnW4pFrFET3w8mSpPW5Z1zEhEETtgepAVeLpUAfrLq6awb9miyGSPYXvCbaT9QaBxNv8crpDqrfh12U",
      "at": "2026-11-04T07:31:02Z",
      "slot": 380715655,
      "kind": "swap",
      "fee_payer": "AEds1ecBDSPPULwK5X4zv3eLuukZzb6H15uoT3gp7x2Q",
      "fee_lamports": 105000,
      "moves": [
        {
          "from": "8PnbpYvcQvmQ6kNQTYCKxJ9o3jgf8i1veFN6V7NHDRmC",
          "to": "CRQ1RNUF4xZ2PxJMZN2xuwtCWyiCtWsyLVe9sNj5zym7",
          "asset": "8EmPfBoLx2nrQkkNPJLiR52VWc3k5HNo7dmEcR4pump",
          "raw": "48000000000000"
        },
        {"from":"CRQ1RNUF4xZ2PxJMZN2xuwtCWyiCtWsyLVe9sNj5zym7","to":"8PnbpYvcQvmQ6kNQTYCKxJ9o3jgf8i1veFN6V7NHDRmC","asset":"SOL","raw":"9300000000"}
      ]
    },
    {
      "signature": "3bcJwpT6YjtPk8S3evA1qP5LB74LhtZNsoeoh2zH3yCzVYvbJRMK3SSbM94nnzuffbqueSZ9U7NzFnfR9kUVaMaT",
      "at": "2026-11-06T19:40:27Z",
      "slot": 381257067,
      "kind": "transfer",
      "fee_payer": "8PnbpYvcQvmQ6kNQTYCKxJ9o3jgf8i1veFN6V7NHDRmC",
      "fee_lamports": 105000,
      "moves": [{"from":"8PnbpYvcQvmQ6kNQTYCKxJ9o3jgf8i1veFN6V7NHDRmC","to":"A3KMhzhWsHQK92MvL6NZ5nmwiwdNZehhoLL3PQm74A79","asset":"SOL","raw":"9000000000"}]
    },
    {
      "signature": "WtdPjq8KGtAQuwuVcvZcenFKpUDLd9CxWvm9Fn1hcLj7ARRbspDskt638euuSGGNbpGpdcW7xK8cmSQM216vYS3",
      "at": "2026-11-06T20:10:02Z",
      "slot": 381261505,
      "kind": "transfer",
      "fee_payer": "EBPrCHLDJRTKqNgPqDnZkKXVXcu9fx6tjwZHq3vLiZ66",
      "fee_lamports": 105000,
      "moves": [{"from":"EBPrCHLDJRTKqNgPqDnZkKXVXcu9fx6tjwZHq3vLiZ66","to":"6pYeeoNs3aPPJSh14Zo3Y9TZ9hEnuoQ1CP1qoETFigor","asset":"SOL","raw":"2000000000"}]
    },
    {
      "signature": "5AsthNKLDURUv4TuiTvnnPQ1rcbCR4zMWPi8hBDxbyf3LGFgJ7w9pt5h3Mani1H9rpjivY4yo6SALY3S1UMvT9iU",
      "at": "2026-11-06T20:11:40Z",
      "slot": 381261750,
      "kind": "transfer",
      "fee_payer": "EBPrCHLDJRTKqNgPqDnZkKXVXcu9fx6tjwZHq3vLiZ66",
      "fee_lamports": 105000,
      "moves": [{"from":"EBPrCHLDJRTKqNgPqDnZkKXVXcu9fx6tjwZHq3vLiZ66","to":"A11rt8oDe85DGBDkLU2PVPzEebuXaovtg1821PTmZnN9","asset":"SOL","raw":"1800000000"}]
    },
    {
      "signature": "2gc3zK1uuF2o4zqMCFwgbDJXCu5VHyPUHwAoMspTrDhogpyAtNCU9dCrCDzLN1VYCSVJPcXWiLS8H4yrRb44YWCL",
      "at": "2026-11-06T20:13:15Z",
      "slot": 381261987,
      "kind": "transfer",
      "fee_payer": "EBPrCHLDJRTKqNgPqDnZkKXVXcu9fx6tjwZHq3vLiZ66",
      "fee_lamports": 105000,
      "moves": [{"from":"EBPrCHLDJRTKqNgPqDnZkKXVXcu9fx6tjwZHq3vLiZ66","to":"3sMK8dR9cX1zKqWHKXTat7Z4mEj6khMjKQZzAYM5EXcp","asset":"SOL","raw":"2200000000"}]
    },
    {
      "signature": "4cxTzctsHvaaN4naUBcxS1bcEdtExUknbE78D1xus3tQWENXQ9eYZWQS8QGDjoNYmfwNp6kpuKRuRBeHGJnHj3ZF",
      "at": "2026-11-06T20:14:09Z",
      "slot": 381262122,
      "kind": "create",
      "fee_payer": "A3KMhzhWsHQK92MvL6NZ5nmwiwdNZehhoLL3PQm74A79",
      "fee_lamports": 23600000,
      "moves": [
        {"from":"A3KMhzhWsHQK92MvL6NZ5nmwiwdNZehhoLL3PQm74A79","to":"6nATSUfLYBkka7c2YAGTQBdynxSD6TLQzEXWc8jFvvcS","asset":"SOL","raw":"2000000000"},
        {
          "from": "6nATSUfLYBkka7c2YAGTQBdynxSD6TLQzEXWc8jFvvcS",
          "to": "A3KMhzhWsHQK92MvL6NZ5nmwiwdNZehhoLL3PQm74A79",
          "asset": "UQCVNg1ZFBdPiUDPmaa8Aw6YeDQi47VTAuL7APqpump",
          "raw": "61000000000000"
        }
      ]
    },
    {
      "signature": "36FWGctzq4JW2rqphVY4wcu9CpXBi4rhpZTiHfvoNuhdfbw7R36DEL52GAbMvKqUjRsL4UiXdL7KG2PCW7Zk8z2n",
      "at": "2026-11-06T20:15:01Z",
      "slot": 381262252,
      "kind": "swap",
      "fee_payer": "6pYeeoNs3aPPJSh14Zo3Y9TZ9hEnuoQ1CP1qoETFigor",
      "fee_lamports": 2144280,
      "moves": [
        {"from":"6pYeeoNs3aPPJSh14Zo3Y9TZ9hEnuoQ1CP1qoETFigor","to":"6nATSUfLYBkka7c2YAGTQBdynxSD6TLQzEXWc8jFvvcS","asset":"SOL","raw":"1400000000"},
        {
          "from": "6nATSUfLYBkka7c2YAGTQBdynxSD6TLQzEXWc8jFvvcS",
          "to": "6pYeeoNs3aPPJSh14Zo3Y9TZ9hEnuoQ1CP1qoETFigor",
          "asset": "UQCVNg1ZFBdPiUDPmaa8Aw6YeDQi47VTAuL7APqpump",
          "raw": "41000000000000"
        }
      ]
    },
    {
      "signature": "4PBCajgmwCbFUDFy9TJVSuuciorGD6cg6xNfGCnVHHo3FwkZzguz9FM9bLtrJV3exXJvqtkB41cuNDJefCdzBHQr",
      "at": "2026-11-06T20:15:30Z",
      "slot": 381262325,
      "kind": "swap",
      "fee_payer": "A11rt8oDe85DGBDkLU2PVPzEebuXaovtg1821PTmZnN9",
      "fee_lamports": 2144280,
      "moves": [
        {"from":"A11rt8oDe85DGBDkLU2PVPzEebuXaovtg1821PTmZnN9","to":"6nATSUfLYBkka7c2YAGTQBdynxSD6TLQzEXWc8jFvvcS","asset":"SOL","raw":"1250000000"},
        {
          "from": "6nATSUfLYBkka7c2YAGTQBdynxSD6TLQzEXWc8jFvvcS",
          "to": "A11rt8oDe85DGBDkLU2PVPzEebuXaovtg1821PTmZnN9",
          "asset": "UQCVNg1ZFBdPiUDPmaa8Aw6YeDQi47VTAuL7APqpump",
          "raw": "36000000000000"
        }
      ]
    },
    {
      "signature": "4usJN69vjpd2P4uZjKWkgSqNoAk9UftJWJABWBrMVApSMMB6qhhTTprwFmBFozkuTWfKuQnqBcGWhasHLouZLbLu",
      "at": "2026-11-06T20:16:02Z",
      "slot": 381262405,
      "kind": "swap",
      "fee_payer": "3sMK8dR9cX1zKqWHKXTat7Z4mEj6khMjKQZzAYM5EXcp",
      "fee_lamports": 2144280,
      "moves": [
        {"from":"3sMK8dR9cX1zKqWHKXTat7Z4mEj6khMjKQZzAYM5EXcp","to":"6nATSUfLYBkka7c2YAGTQBdynxSD6TLQzEXWc8jFvvcS","asset":"SOL","raw":"1300000000"},
        {
          "from": "6nATSUfLYBkka7c2YAGTQBdynxSD6TLQzEXWc8jFvvcS",
          "to": "3sMK8dR9cX1zKqWHKXTat7Z4mEj6khMjKQZzAYM5EXcp",
          "asset": "UQCVNg1ZFBdPiUDPmaa8Aw6YeDQi47VTAuL7APqpump",
          "raw": "35000000000000"
        }
      ]
    },
    {
      "signature": "657rnQYQ6A5D7qB67RsDMgTSa9CdXtVMwjJqnUenaPJGcMS2vfgwdQTstLAxpU4Pz7UFcH6sL73hdEccGdGs3Vk9",
      "at": "2026-11-07T02:44:51Z",
      "slot": 381320727,
      "kind": "swap",
      "fee_payer": "3ojKJsH7A4EPttLHakMj8HmaqDDA2Ky6vE5RiabEmsPd",
      "fee_lamports": 2144280,
      "moves": [
        {"from":"3ojKJsH7A4EPttLHakMj8HmaqDDA2Ky6vE5RiabEmsPd","to":"6nATSUfLYBkka7c2YAGTQBdynxSD6TLQzEXWc8jFvvcS","asset":"SOL","raw":"1900000000"},
        {
          "from": "6nATSUfLYBkka7c2YAGTQBdynxSD6TLQzEXWc8jFvvcS",
          "to": "3ojKJsH7A4EPttLHakMj8HmaqDDA2Ky6vE5RiabEmsPd",
          "asset": "UQCVNg1ZFBdPiUDPmaa8Aw6YeDQi47VTAuL7APqpump",
          "raw": "22000000000000"
        }
      ]
    },
    {
      "signature": "5PeS5WQxVMdytGFHhJhvghTWecESkZynVpvdkYSq4EPN1TYr8i6NCQrXEEgHFS79XxABm2Qv5asLw1zUck9v7r1b",
      "at": "2026-11-07T15:02:09Z",
      "slot": 381431322,
      "kind": "swap",
      "fee_payer": "5TN7TQpQiabLLPQY5D3tNeuXKtUu3MTxS79VuqTwv9Y9",
      "fee_lamports": 2144280,
      "moves": [
        {"from":"5TN7TQpQiabLLPQY5D3tNeuXKtUu3MTxS79VuqTwv9Y9","to":"6nATSUfLYBkka7c2YAGTQBdynxSD6TLQzEXWc8jFvvcS","asset":"SOL","raw":"1600000000"},
        {
          "from": "6nATSUfLYBkka7c2YAGTQBdynxSD6TLQzEXWc8jFvvcS",
          "to": "5TN7TQpQiabLLPQY5D3tNeuXKtUu3MTxS79VuqTwv9Y9",
          "asset": "UQCVNg1ZFBdPiUDPmaa8Aw6YeDQi47VTAuL7APqpump",
          "raw": "17000000000000"
        }
      ]
    },
    {
      "signature": "oXvW7UCPEnU2P4uDWu4SC17ZWiHo9XmVsfAm7JuF5RcTz6N2sMXRJaq8vews8uJruoKDURegE9StPJKu83exKhE",
      "at": "2026-11-07T21:00:05Z",
      "slot": 381485012,
      "kind": "transfer",
      "fee_payer": "8fRGJigQKdML9W3XcMgH3dPdFppiq9JVdot1wK14CY6",
      "fee_lamports": 105000,
      "moves": [{"from":"8fRGJigQKdML9W3XcMgH3dPdFppiq9JVdot1wK14CY6","to":"937ZRwJbpM9Ja7ocDrvCMpk8j1z4sADGrXrj318KeMjC","asset":"SOL","raw":"2000000000"}]
    },
    {
      "signature": "4VHZoNgZLZfYaLmrTdejiUwAAQeG4cDYaXsiBH17tiNYayUdTXJ138mFs8twqttZS6czzyEyoSr8SFbbg4wtLGCa",
      "at": "2026-11-08T11:30:40Z",
      "slot": 381615600,
      "kind": "swap",
      "fee_payer": "6G3g9jx4NX8VuyX2qh2ScKFFBNUzhzih7d8AyFehadj2",
      "fee_lamports": 2144280,
      "moves": [
        {"from":"6G3g9jx4NX8VuyX2qh2ScKFFBNUzhzih7d8AyFehadj2","to":"6nATSUfLYBkka7c2YAGTQBdynxSD6TLQzEXWc8jFvvcS","asset":"SOL","raw":"2400000000"},
        {
          "from": "6nATSUfLYBkka7c2YAGTQBdynxSD6TLQzEXWc8jFvvcS",
          "to": "6G3g9jx4NX8VuyX2qh2ScKFFBNUzhzih7d8AyFehadj2",
          "asset": "UQCVNg1ZFBdPiUDPmaa8Aw6YeDQi47VTAuL7APqpump",
          "raw": "15000000000000"
        }
      ]
    },
    {
      "signature": "34fmEcoF7vTaT4rEJfmp4ZX4uA3oeLEWfu1iLj1m9MTLLEaAagGoodsdPjMALaKybhFe9XKpy1puQ6PidPTkt4qh",
      "at": "2026-11-09T09:12:27Z",
      "slot": 381810867,
      "kind": "swap",
      "fee_payer": "937ZRwJbpM9Ja7ocDrvCMpk8j1z4sADGrXrj318KeMjC",
      "fee_lamports": 2144280,
      "moves": [
        {"from":"937ZRwJbpM9Ja7ocDrvCMpk8j1z4sADGrXrj318KeMjC","to":"6nATSUfLYBkka7c2YAGTQBdynxSD6TLQzEXWc8jFvvcS","asset":"SOL","raw":"1100000000"},
        {
          "from": "6nATSUfLYBkka7c2YAGTQBdynxSD6TLQzEXWc8jFvvcS",
          "to": "937ZRwJbpM9Ja7ocDrvCMpk8j1z4sADGrXrj318KeMjC",
          "asset": "UQCVNg1ZFBdPiUDPmaa8Aw6YeDQi47VTAuL7APqpump",
          "raw": "9000000000000"
        }
      ]
    }
  ],
  "evidence": [
    {
      "alias": "E-01",
      "key": "sha256:d683ee911fc9dcc9b8f25dc28c3cdcb155f9b96c8dfd165e4442c439e2e0b0ce",
      "kind": "tx",
      "at": "2026-11-04T07:30:18Z",
      "summary": "wallet Z -> wallet X · 48,000,000 TOKO; fee paid by Z",
      "signatures": ["58jG7ez5uZKRR7QBrhLAkUZMM8TBfn2AoPbFzpywLWsMxoMJekw8Li17GVttg5iu2Wfpe1MuV5EA9yS9R6tqGFa3"],
      "source": "helius-rpc",
      "read_at": "2026-11-11T08:40:00Z"
    },
    {
      "alias": "E-02",
      "key": "sha256:fbb9890a74fd61d6c612afbab7a8040b9400edcdbb9d5fa401cf1728c4cd9363",
      "kind": "tx",
      "at": "2026-11-04T07:31:02Z",
      "summary": "wallet X sells 48,000,000 TOKO for 9.30 SOL; fee paid by Z",
      "signatures": ["5bHpucgNNjnW4pFrFET3w8mSpPW5Z1zEhEETtgepAVeLpUAfrLq6awb9miyGSPYXvCbaT9QaBxNv8crpDqrfh12U"],
      "source": "helius-rpc",
      "read_at": "2026-11-11T08:40:00Z"
    },
    {
      "alias": "E-03",
      "key": "sha256:2dc1bfb03a5d61dd26c63f85bc44973e5e4b8da9f84d21992e87e4cf1e7e307e",
      "kind": "tx",
      "at": "2026-11-06T19:40:27Z",
      "summary": "wallet X -> deployer · 9.00 SOL",
      "signatures": ["3bcJwpT6YjtPk8S3evA1qP5LB74LhtZNsoeoh2zH3yCzVYvbJRMK3SSbM94nnzuffbqueSZ9U7NzFnfR9kUVaMaT"],
      "source": "helius-rpc",
      "read_at": "2026-11-11T08:40:00Z"
    },
    {
      "alias": "E-04",
      "key": "sha256:42444d60951f7061d09054d6bf7dd88894d7b4448cdb288195f45c7f06eb9f92",
      "kind": "tx",
      "at": "2026-11-06T20:14:09Z",
      "summary": "pump.fun create of QUILL, creator = deployer, dev buy 2.00 SOL for 6.1%",
      "signatures": ["4cxTzctsHvaaN4naUBcxS1bcEdtExUknbE78D1xus3tQWENXQ9eYZWQS8QGDjoNYmfwNp6kpuKRuRBeHGJnHj3ZF"],
      "source": "helius-rpc",
      "read_at": "2026-11-11T08:40:00Z"
    },
    {
      "alias": "E-05",
      "key": "sha256:9c0cce84dba69e2857ffbfdfba6f2d6c04acc252d909873baa6f20b8828690d9",
      "kind": "tx",
      "at": "2026-11-06T20:10:02Z",
      "at_end": "2026-11-06T20:13:15Z",
      "summary": "Exchange D hot wallet -> K1, K2, K3 · 2.00, 1.80, 2.20 SOL",
      "signatures": [
        "WtdPjq8KGtAQuwuVcvZcenFKpUDLd9CxWvm9Fn1hcLj7ARRbspDskt638euuSGGNbpGpdcW7xK8cmSQM216vYS3",
        "5AsthNKLDURUv4TuiTvnnPQ1rcbCR4zMWPi8hBDxbyf3LGFgJ7w9pt5h3Mani1H9rpjivY4yo6SALY3S1UMvT9iU",
        "2gc3zK1uuF2o4zqMCFwgbDJXCu5VHyPUHwAoMspTrDhogpyAtNCU9dCrCDzLN1VYCSVJPcXWiLS8H4yrRb44YWCL"
      ],
      "source": "helius-rpc",
      "read_at": "2026-11-11T08:40:00Z"
    },
    {
      "alias": "E-06",
      "key": "sha256:4c9f27270af7b9533453ad56bb2be4f962c37cbffcc9b8f6141281cb96163fab",
      "kind": "tx",
      "at": "2026-11-06T20:15:01Z",
      "at_end": "2026-11-06T20:16:02Z",
      "summary": "K1, K2, K3 buy 11.2% of supply on the bonding curve",
      "signatures": [
        "36FWGctzq4JW2rqphVY4wcu9CpXBi4rhpZTiHfvoNuhdfbw7R36DEL52GAbMvKqUjRsL4UiXdL7KG2PCW7Zk8z2n",
        "4PBCajgmwCbFUDFy9TJVSuuciorGD6cg6xNfGCnVHHo3FwkZzguz9FM9bLtrJV3exXJvqtkB41cuNDJefCdzBHQr",
        "4usJN69vjpd2P4uZjKWkgSqNoAk9UftJWJABWBrMVApSMMB6qhhTTprwFmBFozkuTWfKuQnqBcGWhasHLouZLbLu"
      ],
      "source": "helius-rpc",
      "read_at": "2026-11-11T08:40:00Z"
    },
    {
      "alias": "E-07",
      "key": "sha256:11756240b6afa1585646dd1e82315037d7388ecb091ce52eb3b70cad27e242e4",
      "kind": "account",
      "at": "2026-11-11T08:40:00Z",
      "summary": "mint account: mint_authority = none, freeze_authority = none",
      "account": "UQCVNg1ZFBdPiUDPmaa8Aw6YeDQi47VTAuL7APqpump",
      "slot": 382238000,
      "source": "solana-rpc",
      "read_at": "2026-11-11T08:40:00Z"
    },
    {
      "alias": "S-01",
      "key": "sha256:b489643313ffd3fd647d62a3e12850170392ca2b0ce200ff4c6ccd41da4fcae2",
      "kind": "social",
      "at": "2026-11-06T20:20:44Z",
      "summary": "post by account 1849302217: \"stealth launch. dev bought nothing.\"",
      "post_url": "https://x.com/quill_sol/status/1986551204338810911",
      "capture_url": "https://web.archive.org/web/20261106210233/https://x.com/quill_sol/status/1986551204338810911",
      "captured_at": "2026-11-06T21:02:33Z",
      "source": "wayback",
      "read_at": "2026-11-11T08:40:00Z"
    }
  ],
  "holdings": [
    {"owner":"6nATSUfLYBkka7c2YAGTQBdynxSD6TLQzEXWc8jFvvcS","raw":"732000000000000","pct":73.2,"known":true,"read_at":"2026-11-11T08:40:00Z"},
    {"owner":"A3KMhzhWsHQK92MvL6NZ5nmwiwdNZehhoLL3PQm74A79","raw":"61000000000000","pct":6.1,"known":false,"read_at":"2026-11-11T08:40:00Z"},
    {"owner":"6pYeeoNs3aPPJSh14Zo3Y9TZ9hEnuoQ1CP1qoETFigor","raw":"41000000000000","pct":4.1,"known":false,"read_at":"2026-11-11T08:40:00Z"},
    {"owner":"A11rt8oDe85DGBDkLU2PVPzEebuXaovtg1821PTmZnN9","raw":"36000000000000","pct":3.6,"known":false,"read_at":"2026-11-11T08:40:00Z"},
    {"owner":"3sMK8dR9cX1zKqWHKXTat7Z4mEj6khMjKQZzAYM5EXcp","raw":"35000000000000","pct":3.5,"known":false,"read_at":"2026-11-11T08:40:00Z"},
    {"owner":"3ojKJsH7A4EPttLHakMj8HmaqDDA2Ky6vE5RiabEmsPd","raw":"22000000000000","pct":2.2,"known":false,"read_at":"2026-11-11T08:40:00Z"},
    {"owner":"5TN7TQpQiabLLPQY5D3tNeuXKtUu3MTxS79VuqTwv9Y9","raw":"17000000000000","pct":1.7,"known":false,"read_at":"2026-11-11T08:40:00Z"},
    {"owner":"6G3g9jx4NX8VuyX2qh2ScKFFBNUzhzih7d8AyFehadj2","raw":"15000000000000","pct":1.5,"known":false,"read_at":"2026-11-11T08:40:00Z"},
    {"owner":"937ZRwJbpM9Ja7ocDrvCMpk8j1z4sADGrXrj318KeMjC","raw":"9000000000000","pct":0.9,"known":false,"read_at":"2026-11-11T08:40:00Z"}
  ],
  "top10_pct_excluding_known": 23.6,
  "other_launches": [],
  "market": [
    {"field":"holder_count","value":"1204","source":"helius-das","read_at":"2026-11-11T08:40:00Z"},
    {"field":"holder_count","value":"1177","source":"market-aggregator","read_at":"2026-11-11T08:31:00Z"},
    {"field":"market_cap_usd","value":"38900.00","source":"market-aggregator","read_at":"2026-11-11T08:40:00Z"}
  ],
  "checks": [
    {
      "check": "mint_authority",
      "state": "clear",
      "observed": {"mint_authority":null},
      "evidence": ["E-07"],
      "source": "solana-rpc getAccountInfo(mint)",
      "read_at": "2026-11-11T08:40:00Z"
    },
    {
      "check": "freeze_authority",
      "state": "clear",
      "observed": {"freeze_authority":null},
      "evidence": ["E-07"],
      "source": "solana-rpc getAccountInfo(mint)",
      "read_at": "2026-11-11T08:40:00Z"
    },
    {
      "check": "metadata_mutable",
      "state": "unverified",
      "observed": {},
      "gap": "G-04",
      "source": "solana-rpc getAccountInfo(metadata): HTTP 429 after 3 retries",
      "read_at": "2026-11-11T08:40:00Z"
    },
    {
      "check": "third_party_score",
      "state": "unverified",
      "observed": {},
      "gap": "G-05",
      "source": "rugcheck: timeout after 10 s",
      "read_at": "2026-11-11T08:40:00Z"
    },
    {
      "check": "holder_concentration",
      "state": "detected",
      "observed": {"top10_pct_excluding_known":23.6},
      "source": "holdings read",
      "read_at": "2026-11-11T08:40:00Z"
    }
  ],
  "social": {
    "account_id": "1849302217",
    "linked_by": "metadata link x.com/quill_sol at creation",
    "linked_evidence": ["E-04"],
    "posts": [
      {
        "post_id": "1986551204338810911",
        "created_at": "2026-11-06T20:20:44Z",
        "state": "inaccessible",
        "evidence": ["S-01"],
        "last_check": {"at":"2026-11-11T08:42:10Z","via":"public post URL","result":"\"This post is unavailable\""},
        "delete_event": null
      }
    ]
  },
  "links": [
    {
      "id": "L-01",
      "from": "8PnbpYvcQvmQ6kNQTYCKxJ9o3jgf8i1veFN6V7NHDRmC",
      "to": "A3KMhzhWsHQK92MvL6NZ5nmwiwdNZehhoLL3PQm74A79",
      "type": "funding",
      "level": "fact",
      "evidence": ["E-03"],
      "reason": "Wallet X sent the deployer 9.00 SOL 34 minutes before the create.",
      "caveat": "Funding shows a relationship between the two wallets. On its own it does not show that one person controls both."
    },
    {
      "id": "L-02",
      "from": "6pYeeoNs3aPPJSh14Zo3Y9TZ9hEnuoQ1CP1qoETFigor",
      "to": "A11rt8oDe85DGBDkLU2PVPzEebuXaovtg1821PTmZnN9",
      "type": "shared_service",
      "level": "weak",
      "evidence": ["E-05","E-06"],
      "reason": "K1 and K2 were funded by the same exchange hot wallet 98 seconds apart and bought within 29 seconds.",
      "caveat": "Exchange withdrawals are shared by thousands of users. Weak link; not counted in any group."
    },
    {
      "id": "L-03",
      "from": "A11rt8oDe85DGBDkLU2PVPzEebuXaovtg1821PTmZnN9",
      "to": "3sMK8dR9cX1zKqWHKXTat7Z4mEj6khMjKQZzAYM5EXcp",
      "type": "shared_service",
      "level": "weak",
      "evidence": ["E-05","E-06"],
      "reason": "K2 and K3 were funded by the same exchange hot wallet 95 seconds apart and bought within 32 seconds.",
      "caveat": "Exchange withdrawals are shared by thousands of users. Weak link; not counted in any group."
    }
  ],
  "groups": [],
  "findings": [
    {
      "id": "F-01",
      "module": "overview",
      "level": "fact",
      "text": "The deployer created QUILL and bought 6.1% of supply in the creation transaction.",
      "evidence": ["E-04"]
    },
    {
      "id": "F-02",
      "module": "funding",
      "level": "fact",
      "text": "The 9.00 SOL wallet X sent to the deployer came from selling 48,000,000 TOKO that wallet X had received from wallet Z.",
      "evidence": ["E-01","E-02","E-03"]
    },
    {
      "id": "F-03",
      "module": "funding",
      "level": "hypothesis",
      "text": "Wallet Z is connected to the deployer beyond this transfer chain.",
      "evidence": ["E-01","E-02"],
      "gaps": ["G-01"],
      "confirm_with": "Where wallet Z got its TOKO, or any direct transfer between Z and the deployer."
    },
    {
      "id": "F-04",
      "module": "holders",
      "level": "weak",
      "text": "K1, K2 and K3 were funded by the same exchange hot wallet within four minutes and bought 11.2% within a minute of each other.",
      "evidence": ["E-05","E-06"]
    },
    {
      "id": "F-05",
      "module": "social",
      "level": "fact",
      "text": "Six minutes after the create, the linked account posted that the dev bought nothing; the create transaction includes a 2.00 SOL dev buy.",
      "evidence": ["S-01","E-04"]
    }
  ],
  "gaps": [
    {
      "id": "G-01",
      "module": "funding",
      "kind": "trace_end",
      "tag": "trace",
      "text": "Wallet X never received SOL by transfer: its SOL comes from selling TOKO received from wallet Z. Where Z got the TOKO is not traced.",
      "evidence": ["E-01","E-02"]
    },
    {
      "id": "G-02",
      "module": "social",
      "kind": "source_unavailable",
      "tag": "partial",
      "text": "X API answered 429 on every retry of this read: profile history and mentions of the mint are missing. The next refresh retries it."
    },
    {
      "id": "G-03",
      "module": "social",
      "kind": "unconfirmed_deletion",
      "tag": "social",
      "text": "The 11-06 post is unavailable at its URL on 11-11. Deletion is not confirmed: the account may be protected or the post withheld.",
      "evidence": ["S-01"]
    },
    {
      "id": "G-04",
      "module": "security",
      "kind": "check_failed",
      "tag": "open",
      "text": "Metadata mutability could not be read: the metadata account read failed with HTTP 429 after 3 retries."
    },
    {
      "id": "G-05",
      "module": "security",
      "kind": "source_unavailable",
      "tag": "partial",
      "text": "The third-party score did not answer (timeout after 10 s); no score is shown."
    },
    {
      "id": "G-06",
      "module": "holders",
      "kind": "conflicting_sources",
      "tag": "open",
      "text": "Holder count differs between sources: 1,204 (Helius DAS) and 1,177 (market aggregator, read 9 minutes earlier)."
    },
    {
      "id": "G-07",
      "module": "holders",
      "kind": "conflicting_sources",
      "tag": "link",
      "text": "The funder of K1 to K3 is labeled an exchange hot wallet by Helius and a market maker by InsightX."
    }
  ],
  "modules": {
    "overview": "ready",
    "holders": "ready",
    "security": "partial",
    "deployer": "ready",
    "funding": "partial",
    "social": "partial",
    "summary": "ready",
    "watchlists": "ready",
    "cases": "ready"
  }
}
```
