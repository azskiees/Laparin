pipeline {
  agent any

  options {
    skipDefaultCheckout(true)      // checkout dilakukan sekali di stage 'Checkout'
    disableConcurrentBuilds()      // cegah dua deploy bentrok di host yang sama
    timeout(time: 30, unit: 'MINUTES')
  }

  // Tantangan K04: pipeline berparameter staging / production
  parameters {
    choice(name: 'TARGET', choices: ['staging', 'production'], description: 'Lingkungan tujuan deploy')
  }

  environment {
    // params.TARGET bernilai null pada build pertama (parameter belum terdaftar),
    // jadi beri default 'staging' agar PROJECT tidak menjadi "laparin-null".
    DEPLOY_ENV = "${params.TARGET ?: 'staging'}"
    IMAGE      = 'wahyuda11/laparin'
    IMAGE_TAG  = "${env.BUILD_NUMBER}"
    APP_PORT   = "${(params.TARGET ?: 'staging') == 'production' ? '8000' : '8001'}"
    PROJECT    = "laparin-${params.TARGET ?: 'staging'}"
    ENV_CRED   = "laparin-env-${params.TARGET ?: 'staging'}"   // Secret file di Jenkins Credentials
    // Smoke test mencoba host-host ini berurutan: 'localhost' (Jenkins terpasang langsung
    // di mesin) lalu 'host.docker.internal' (Jenkins berjalan di dalam container).
    SMOKE_HOSTS = 'localhost host.docker.internal'
  }

  stages {
    stage('Checkout') {
      steps { checkout scm }
    }

    stage('Cek Tools') {
      // Gagal cepat dengan pesan jelas kalau agent Jenkins belum punya docker / compose / curl
      steps {
        sh '''
          docker version
          docker compose version
          curl --version | head -1
        '''
      }
    }

    stage('Test') {
      steps { sh 'docker build --target test -t "$IMAGE:test" .' }
    }

    stage('Build Image') {
      steps { sh 'docker build --target runtime -t "$IMAGE:$IMAGE_TAG" -t "$IMAGE:latest" .' }
    }

    stage('Push Image') {
      steps {
        withCredentials([usernamePassword(credentialsId: 'dockerhub-credentials',
                         usernameVariable: 'DH_USER', passwordVariable: 'DH_PASS')]) {
          sh '''
            echo "$DH_PASS" | docker login -u "$DH_USER" --password-stdin
            docker push "$IMAGE:$IMAGE_TAG"
            docker push "$IMAGE:latest"
          '''
        }
      }
    }

    stage('Deploy') {
      steps {
        withCredentials([file(credentialsId: env.ENV_CRED, variable: 'ENVFILE')]) {
          // IMAGE, IMAGE_TAG dan APP_PORT sudah di-export oleh blok environment,
          // dan variabel shell mengalahkan nilai di --env-file, jadi image & port
          // yang dipakai compose selalu sesuai build ini.
          sh '''
            docker compose -p "$PROJECT" --env-file "$ENVFILE" pull app
            docker compose -p "$PROJECT" --env-file "$ENVFILE" up -d db
            docker compose -p "$PROJECT" --env-file "$ENVFILE" run --rm app node src/migrate.js
            docker compose -p "$PROJECT" --env-file "$ENVFILE" run --rm app node src/seed.js
            docker compose -p "$PROJECT" --env-file "$ENVFILE" up -d --remove-orphans
            docker compose -p "$PROJECT" --env-file "$ENVFILE" ps
          '''
        }
      }
    }

    stage('Smoke Test') {
      steps {
        sh '''
          for i in $(seq 1 20); do
            for H in $SMOKE_HOSTS; do
              CODE=$(curl -s -o /dev/null -w "%{http_code}" "http://$H:$APP_PORT/health" || true)
              echo "percobaan $i: http://$H:$APP_PORT/health -> HTTP $CODE"
              if [ "$CODE" = "200" ]; then exit 0; fi
            done
            sleep 5
          done
          echo "Smoke test gagal: /health tidak 200"
          exit 1
        '''
      }
    }
  }

  post {
    always  { sh 'docker logout || true' }
    success { echo "Pipeline SUKSES: Laparin (${env.DEPLOY_ENV}) ter-deploy dengan tag ${env.BUILD_NUMBER}" }
    failure { echo "Pipeline GAGAL: cek stage yang merah (target: ${env.DEPLOY_ENV})" }
  }
}
