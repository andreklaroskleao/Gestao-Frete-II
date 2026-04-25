# FreteHub MVP

MVP de app para gestão de fretes usando HTML, CSS, JavaScript, Firebase Auth e Firestore.

## Estrutura

```text
index.html
login.html
cadastro-caminhoneiro.html
gestor.html
caminhoneiro.html
css/
  home.css
  auth.css
  dashboard.css
js/
  firebase.js
  auth.js
  gestor.js
  caminhoneiro.js
```

## Funcionalidades do MVP

### Home
- Apresentação do app.
- Botão para cadastro de caminhoneiro.
- Botão para acesso do gestor.

### Gestor
- Dashboard com indicadores.
- Cadastro de novos fretes.
- Listagem e filtro de fretes por status.
- Visualização de candidaturas por frete.
- Aprovação ou recusa de caminhoneiros.
- Visualização de caminhoneiros e veículos cadastrados.

### Caminhoneiro
- Cadastro e login.
- Cadastro de múltiplos veículos.
- Listagem de fretes abertos.
- Busca por origem, destino, carga ou veículo.
- Candidatura em fretes.
- Acompanhamento das próprias candidaturas.

## Coleções Firestore usadas

```text
usuarios/{uid}
caminhoneiros/{uid}
caminhoneiros/{uid}/veiculos/{vehicleId}
fretes/{freightId}
candidaturas/{freightId_uid}
```

## Criar usuário gestor

O cadastro público cria usuários com `role: "caminhoneiro"`.
Para criar um gestor, crie um usuário no Firebase Authentication e depois crie manualmente este documento no Firestore:

Coleção: `usuarios`
Documento: UID do usuário

```json
{
  "name": "Gestor FreteHub",
  "email": "gestor@email.com",
  "role": "gestor",
  "status": "ativo"
}
```

## Regras Firestore iniciais para teste

Use apenas em desenvolvimento. Para produção, refine por papel e por dono do documento.

```js
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function signedIn() {
      return request.auth != null;
    }

    match /usuarios/{userId} {
      allow read: if signedIn();
      allow create, update: if signedIn() && request.auth.uid == userId;
    }

    match /caminhoneiros/{driverId} {
      allow read: if signedIn();
      allow create, update: if signedIn() && request.auth.uid == driverId;

      match /veiculos/{vehicleId} {
        allow read: if signedIn();
        allow create, update, delete: if signedIn() && request.auth.uid == driverId;
      }
    }

    match /fretes/{freightId} {
      allow read: if signedIn();
      allow create, update, delete: if signedIn();
    }

    match /candidaturas/{applicationId} {
      allow read, create, update: if signedIn();
    }
  }
}
```

## Como rodar

1. Ative Firebase Authentication com provedor E-mail/Senha.
2. Crie o banco Firestore.
3. Publique estes arquivos em um servidor local ou hospedagem estática.
4. Para teste local, use uma extensão como Live Server no VS Code.

