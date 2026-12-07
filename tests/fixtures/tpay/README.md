These synthetic certificates and the signer private key are test-only fixtures.
They are not Tpay certificates and have no access to any service. Tests replace
certificate HTTP responses with these fixtures to exercise real RSA verification.
