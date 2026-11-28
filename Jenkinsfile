pipeline {
  agent any

  options {
    skipDefaultCheckout(true)      // checkout dilakukan sekali saja di stage 'Checkout'
    disableConcurrentBuilds()      // cegah dua deploy berjalan bersamaan ke project yang sama
    timeout(time: 30, unit: 'MINUTES')
  }

  // Tantangan K04: pipeline berparameter staging / production
  parameters {
    choice(name: 'TARGET', choices: ['staging', 'production'], description: 'Lingkungan tujuan deploy')
  }

  environment {
    // Pada build pertama, params.TARGET masih null (parameter belum terdaftar di job),
    // jadi pakai default 'staging' agar tidak jadi "laparin-null".
    TARGET_ENV = "${params.TARGET ?: 'staging'}"
    IMAGE      = 'wahyuda11/laparin'
    TAG        = "${env.BUILD_NUMBER}"
    APP_PORT   = "${(params.TARGET ?: 'staging') == 'production' ? '8000' : '8001'}"
    PROJECT    = "laparin-${params.TARGET ?: 'staging'}"
    ENV_CRED   = "laparin-env-${params.TARGET ?: 'staging'}"   // Secret file di Jenkins Credentials
  }

  stages {
    stage('Checkout') {
      steps { checkout scm }
    }

    stage('Test') {
      steps { sh 'docker build --target test -t "$IMAGE:test" .' }
    }

    stage('Build Image') {
      steps { sh 'docker build --target runtime -t "$IMAGE:$TAG" -t "$IMAGE:latest" .' }
    }

    stage('Push Image') {
      steps {
        withCredentials([usernamePassword(credentialsId: 'dockerhub-credentials',
                         usernameVariable: 'DH_USER', passwordVariable: 'DH_PASS')]) {
          sh '''
            echo "$DH_PASS" | docker login -u "$DH_USER" --password-stdin
            docker push "$IMAGE:$TAG"
            docker push "$IMAGE:latest"
          '''
        }
      }
    }

    stage('Deploy') {
      steps {
        withCredentials([file(credentialsId: env.ENV_CRED, variable: 'ENVFILE')]) {
          // IMAGE, IMAGE_TAG dan APP_PORT dari environment Jenkins mengalahkan nilai di env file,
          // sehingga port yang di-deploy selalu sama dengan port yang dicek di Smoke Test.
          sh '''
            set -e
            export IMAGE_TAG="$TAG"
            dc() { docker compose -p "$PROJECT" --env-file "$ENVFILE" "$@"; }
            dc pull app
            dc up -d db
            dc run --rm app node src/migrate.js
            dc run --rm app node src/seed.js
            dc up -d --remove-orphans
            dc ps
          '''
        }
      }
    }

    stage('Smoke Test') {
      steps {
        // Jika Jenkins berjalan di dalam container, ganti localhost dengan host.docker.internal
        sh '''
          for i in $(seq 1 20); do
            CODE=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:$APP_PORT/health" || true)
            echo "percobaan $i: HTTP $CODE"
            [ "$CODE" = "200" ] && exit 0
            sleep 5
          done
          echo "Smoke test gagal: /health tidak 200"
          exit 1
        '''
      }
    }
  }

  post {
    success {
      echo "Pipeline SUKSES: Laparin (${env.TARGET_ENV}) ter-deploy dengan tag ${env.TAG}"
    }
    failure {
      echo "Pipeline GAGAL: cek stage yang merah (target: ${env.TARGET_ENV})"
      // Tampilkan log aplikasi untuk membantu debugging (tidak menggagalkan post jika belum ada container)
      sh 'docker compose -p "$PROJECT" logs --tail=100 app || true'
    }
    always {
      sh 'docker logout || true'
    }
  }
}
