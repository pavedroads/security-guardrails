# /etc/openbao/openbao.hcl on the approval machine: OpenBao 2.7.4, as its own Debian package starts it.
# It signs, and it gives a key to nobody. It opens itself with the key that systemd hands over in memory (recipe on the machine, chapter 4).
# It sets itself up at the very first start and leaves no root token. So whatever is missing here can't be added later:
# then its data is thrown away, it starts again, and the key for permits is a new one.
ui = false
api_addr = "http://127.0.0.1:8200"

listener "tcp" {
  address = "127.0.0.1:8200"      # it answers on the machine itself only
  tls_disable = true
}
storage "pebbledb" {
  path = "/opt/openbao/data"
}
seal "static" {
  current_key_id = "first"
  current_key = "file:///run/credentials/openbao.service/openbao.seal"
}

# Every question is written down, before it is answered. When it can't be written, there is no signature.
audit "file" "every-question" {
  options {
    file_path = "/var/log/openbao/audit.log"
  }
}

initialize "keys" {
  request "engine" {
    operation = "update"
    path = "sys/mounts/transit"
    data = {
      type = "transit"
    }
  }
  # Signs permits. Production has the public half.
  request "permit" {
    operation = "update"
    path = "transit/keys/permit"
    data = {
      type = "ecdsa-p256"
    }
  }
  # Signs the calls of the approval service to Pave (recipe on signing in, step 6).
  request "calls" {
    operation = "update"
    path = "transit/keys/approval-calls"
    data = {
      type = "ed25519"
    }
  }
}

initialize "rights" {
  # What the approval service may do: ask for a signature with these three keys, and read two public halves. Nothing else.
  request "sign" {
    operation = "update"
    path = "sys/policies/acl/approval"
    data = {
      policy = <<-RIGHTS
        path "transit/sign/permit/sha2-256" { capabilities = ["update"] }
        path "transit/keys/permit" { capabilities = ["read"] }
        path "transit/sign/approval-calls" { capabilities = ["update"] }
        path "transit/keys/approval-calls" { capabilities = ["read"] }
        path "transit/sign/approval-app/sha2-256" { capabilities = ["update"] }
      RIGHTS
    }
  }
  # Brings in the key of the GitHub App `approval`, once. A key that is there can't be replaced this way.
  request "bring" {
    operation = "update"
    path = "sys/policies/acl/bring-app-key"
    data = {
      policy = <<-RIGHTS
        path "transit/wrapping_key" { capabilities = ["read"] }
        path "transit/keys/approval-app/import" { capabilities = ["create", "update"] }
      RIGHTS
    }
  }
}

initialize "who" {
  request "sign-in" {
    operation = "update"
    path = "sys/auth/userpass"
    data = {
      type = "userpass"
    }
  }
  request "approval" {
    operation = "update"
    path = "auth/userpass/users/approval"
    data = {
      password = {
        eval_type = "string"
        eval_source = "file"
        path = "/etc/openbao/approval.password"
      }
      token_policies = ["approval"]
      token_no_default_policy = true
      token_ttl = "20m"
      token_max_ttl = "20m"
    }
  }
  request "bring-app-key" {
    operation = "update"
    path = "auth/userpass/users/bring-app-key"
    data = {
      password = {
        eval_type = "string"
        eval_source = "file"
        path = "/etc/openbao/bring-app-key.password"
      }
      token_policies = ["bring-app-key"]
      token_no_default_policy = true
      token_ttl = "5m"
      token_max_ttl = "5m"
    }
  }
}
