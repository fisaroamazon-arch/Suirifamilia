#!/usr/bin/env bash
set +x
set -euo pipefail
umask 077

repo='fisaroamazon-arch/Suirifamilia'
alias_chave='suiri-familia'
pasta_chave="$HOME/.suiri-familia"
chave="$pasta_chave/assinatura-oficial.p12"
backup='/sdcard/Download/Suiri-Familia-chave-assinatura.p12'

for programa in gh keytool; do
    if ! command -v "$programa" >/dev/null; then
        echo "O comando $programa precisa estar instalado no Termux."
        exit 1
    fi
done
if ! gh auth status --hostname github.com >/dev/null 2>&1; then
    echo 'Entre no GitHub com gh auth login e rode este arquivo novamente.'
    exit 1
fi
if [[ ! -w "$(dirname "$backup")" ]]; then
    echo 'Permita ao Termux salvar na pasta Downloads e rode este arquivo novamente.'
    exit 1
fi

mkdir -p "$pasta_chave"
chmod 700 "$pasta_chave"
if [[ -f "$chave" && -f "$backup" ]] && ! cmp -s "$chave" "$backup"; then
    echo 'As duas cópias da chave são diferentes. Confira qual pertence ao Suíri Família.'
    exit 1
fi
if [[ ! -f "$chave" && -f "$backup" ]]; then
    cp -n "$backup" "$chave"
    chmod 600 "$chave"
fi

if [[ -f "$chave" ]]; then
    prompt='Digite a senha da chave já criada e aperte Enter: '
else
    prompt='Crie uma senha forte para a nova chave e aperte Enter: '
fi
read -r -s -p "$prompt" senha </dev/tty
printf '\n'

if [[ ! -f "$chave" ]]; then
    read -r -s -p 'Repita a senha e aperte Enter: ' confirmacao </dev/tty
    printf '\n'
    if [[ "$senha" != "$confirmacao" ]]; then
        echo 'As senhas digitadas são diferentes. Rode o comando novamente.'
        exit 1
    fi
    unset confirmacao

    pasta_temporaria="$(mktemp -d "$pasta_chave/.geracao-XXXXXX")"
    trap 'rm -f "$pasta_temporaria/chave.p12"; rmdir "$pasta_temporaria"' EXIT
    SUIRI_SENHA_ASSINATURA="$senha" keytool -genkeypair         -keystore "$pasta_temporaria/chave.p12" -storetype PKCS12         -storepass:env SUIRI_SENHA_ASSINATURA -keypass:env SUIRI_SENHA_ASSINATURA         -alias "$alias_chave" -keyalg RSA -keysize 3072 -validity 10000         -dname 'CN=Suiri Familia, O=Suiri, C=BR'
    if ! mv -n -- "$pasta_temporaria/chave.p12" "$chave" || [[ -e "$pasta_temporaria/chave.p12" ]]; then
        echo 'Não foi possível salvar a chave. Confira se já existe uma assinatura na pasta do Suíri Família.'
        exit 1
    fi
fi

certificado="$(
    SUIRI_SENHA_ASSINATURA="$senha" keytool -list -v -J-Duser.language=en         -keystore "$chave" -storetype PKCS12 -storepass:env SUIRI_SENHA_ASSINATURA -alias "$alias_chave" |
        awk '/SHA256:/ {gsub(/:/, "", $2); print tolower($2)}'
)"
if [[ ! "$certificado" =~ ^[0-9a-f]{64}$ ]]; then
    echo 'Não foi possível identificar o certificado da chave.'
    exit 1
fi
if [[ "$certificado" == '53f4e9eebec71a4a43bf0c09d458722b5ce49e25788ebea03ee6efc9c6f46ca9' ]]; then
    echo 'Esta chave é a do APK 1.0.3. A compilação com chave nova precisa de outro certificado.'
    exit 1
fi

if [[ ! -f "$backup" ]]; then
    cp -n "$chave" "$backup"
fi
if ! cmp -s "$chave" "$backup"; then
    echo 'A cópia em Downloads não corresponde à chave gerada.'
    exit 1
fi

base64 -w 0 "$chave" | gh secret set SUIRI_ANDROID_KEYSTORE_BASE64 --app actions --repo "$repo"
printf '%s' "$alias_chave" | gh secret set SUIRI_ANDROID_KEY_ALIAS --app actions --repo "$repo"
printf '%s' "$senha" | gh secret set SUIRI_ANDROID_STORE_PASSWORD --app actions --repo "$repo"
printf '%s' "$senha" | gh secret set SUIRI_ANDROID_KEY_PASSWORD --app actions --repo "$repo"
printf '%s' "$certificado" | gh secret set SUIRI_ANDROID_CERT_SHA256 --app actions --repo "$repo"
unset senha

echo 'Chave cadastrada nos segredos do Suíri Família.'
echo 'Cópia protegida pela senha: Downloads/Suiri-Familia-chave-assinatura.p12'
