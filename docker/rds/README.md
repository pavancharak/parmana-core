# RDS CA bundle

`ap-south-1-bundle.pem` is the public certificate bundle for Amazon RDS in the `ap-south-1` region. It is copied into the runtime image at `/etc/parmana/rds-ca.pem`, and production sets `PARMANA_DATABASE_CA_FILE` to that path (`infra/parmana-prod-api/main.tf`). With the CA set, the database certificate is verified.

- Source: `https://truststore.pki.rds.amazonaws.com/ap-south-1/ap-south-1-bundle.pem`
- Fetched: 2026-12-11
- SHA-256: `ca4a9dc14e06c3f84274eff3ffed0e5d4d3463141593e1159eb4a0904df6cd74`
- Contents: three Amazon RDS root certificates for ap-south-1: RSA2048 G1 (expires 2061), ECC384 G1 (expires 2121), and RSA4096 G1 (expires 2121).

These certificates are public. Nothing secret is stored here.

To refresh: download the bundle again, check the SHA-256 against the value recorded here if the source has not changed, and update this file in the same commit.
