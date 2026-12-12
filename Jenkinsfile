def cmd(String command) {
  if (isUnix()) {
    sh command
  } else {
    bat "@${command}"
  }
}

def runStatus(String command) {
  return isUnix() ? sh(script: command, returnStatus: true)
                  : bat(script: "@${command}", returnStatus: true)
}

def v(String name) {
  return isUnix() ? "\$${name}" : "%${name}%"
}

pipeline {
  agent any

  options {
    skipDefaultCheckout(true)
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
  }

  parameters {
    choice(name: 'TARGET', choices: ['staging', 'production'], description: 'Lingkungan tujuan deploy')
  }

  environment {
    DEPLOY_ENV = "${params.TARGET ?: 'staging'}"
    IMAGE      = 'wahyuda11/laparin'
    IMAGE_TAG  = "${env.BUILD_NUMBER}"
    APP_PORT   = "${(params.TARGET ?: 'staging') == 'production' ? '8000' : '8001'}"
    PROJECT    = "laparin-${params.TARGET ?: 'staging'}"
    ENV_CRED   = "laparin-env-${params.TARGET ?: 'staging'}"
  }

  stages {
    stage('Checkout') {
      steps { checkout scm }
    }

    stage('Cek Tools') {
      steps {
        script {
          echo "Agent: ${isUnix() ? 'Linux/Mac (sh)' : 'Windows (bat)'} | target: ${env.DEPLOY_ENV} | port: ${env.APP_PORT}"
          cmd 'docker version'
          cmd 'docker compose version'
          cmd 'curl --version'
        }
      }
    }

    stage('Test') {
      steps { script { cmd "docker build --target test -t ${v('IMAGE')}:test ." } }
    }

    stage('Build Image') {
      steps {
        script { cmd "docker build --target runtime -t ${v('IMAGE')}:${v('IMAGE_TAG')} -t ${v('IMAGE')}:latest ." }
      }
    }

    stage('Push Image') {
      steps {
        withCredentials([usernamePassword(credentialsId: 'dockerhub-credentials',
                         usernameVariable: 'DH_USER', passwordVariable: 'DH_PASS')]) {
          script {
            if (!env.IMAGE.startsWith("${env.DH_USER}/")) {
              error("IMAGE '${env.IMAGE}' bukan milik akun Docker Hub di credential 'dockerhub-credentials'. " +
                    "Ubah IMAGE di Jenkinsfile menjadi '<username-dockerhub>/laparin'.")
            }
            if (isUnix()) {
              sh 'echo "$DH_PASS" | docker login -u "$DH_USER" --password-stdin'
            } else {
              powershell 'docker login -u $env:DH_USER -p $env:DH_PASS; exit $LASTEXITCODE'
            }
            cmd "docker push ${v('IMAGE')}:${v('IMAGE_TAG')}"
            cmd "docker push ${v('IMAGE')}:latest"
          }
        }
      }
    }

    stage('Deploy') {
      steps {
        withCredentials([file(credentialsId: env.ENV_CRED, variable: 'ENVFILE')]) {
          script {
            def dc = "docker compose -p ${v('PROJECT')} --env-file \"${v('ENVFILE')}\""
            cmd "${dc} pull app"
            cmd "${dc} up -d db"
            cmd "${dc} run --rm app node src/migrate.js"
            cmd "${dc} run --rm app node src/seed.js"
            cmd "${dc} up -d --remove-orphans"
            cmd "${dc} ps"
          }
        }
      }
    }

    stage('Smoke Test') {
      steps {
        script {
          def hosts = ['localhost', 'host.docker.internal']
          def nullOut = isUnix() ? '/dev/null' : 'NUL'
          def ok = false
          for (int i = 1; i <= 20 && !ok; i++) {
            for (int h = 0; h < hosts.size() && !ok; h++) {
              def url = "http://${hosts[h]}:${env.APP_PORT}/health"
              echo "percobaan ${i}: ${url}"
              ok = (runStatus("curl -fsS -o ${nullOut} ${url}") == 0)
            }
            if (!ok) { sleep(time: 5, unit: 'SECONDS') }
          }
          if (!ok) { error('Smoke test gagal: /health tidak membalas 200') }
          echo 'Smoke test OK: /health membalas 200'
        }
      }
    }
  }

  post {
    always  { script { runStatus('docker logout') } }
    success { echo "Pipeline SUKSES: Laparin (${env.DEPLOY_ENV}) ter-deploy dengan tag ${env.BUILD_NUMBER}" }
    failure { echo "Pipeline GAGAL: cek stage yang merah (target: ${env.DEPLOY_ENV})" }
  }
}
