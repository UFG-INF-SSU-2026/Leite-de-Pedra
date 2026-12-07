terraform {
  required_version = ">= 1.6"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 6.0" }
    tls = { source = "hashicorp/tls", version = "~> 4.0" }
  }
}

variable "regiao" {
  default = "us-east-1"
}

variable "tipo_instancia" {
  default = "t3.small"
}

variable "repositorio" {
  default = "https://github.com/UFG-INF-SSU-2026/Leite-de-Pedra.git"
}

variable "branch" {
  description = "Branch que as instâncias clonam; precisa ter infra/ e as variáveis do docker-compose.yml"
  default     = "main"
}

variable "segredos" {
  description = "Pasta .local/ gerada por broker/configurar-seguranca.sh, banco/configurar-banco.sh e backend/configurar-backend.sh"
  default     = "../.local"
}

variable "colecao" {
  description = "Coleção do Rekognition criada aqui; separada da de desenvolvimento, porque o banco da nuvem começa vazio"
  default     = "leite-de-pedra-aws"
}

variable "backend_sem_tls" {
  description = "true = backend em HTTP, para testar o app sem instalar a CA. Senhas, tokens e fotos passam sem criptografia pela internet; não atende o Marco 4"
  type        = bool
  default     = false
}

variable "origens_publicas" {
  description = "Redes que alcançam o backend (8444) e o broker (8883)"
  type        = list(string)
  default     = ["0.0.0.0/0"]
}

provider "aws" {
  region = var.regiao
  default_tags {
    tags = { Projeto = "leite-de-pedra" }
  }
}

data "aws_caller_identity" "atual" {}

data "aws_availability_zones" "disponiveis" {
  state = "available"
}

data "aws_ssm_parameter" "ubuntu" {
  name = "/aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id"
}

locals {
  prefixo = "/leite-de-pedra"
  conta   = data.aws_caller_identity.atual.account_id

  ip = {
    banco       = "10.42.1.10"
    broker      = "10.42.1.11"
    processador = "10.42.1.12"
    backend     = "10.42.1.13"
  }

  servicos = {
    banco       = "banco"
    broker      = "broker observabilidade"
    processador = "processador"
    backend     = "backend"
  }

  certificados = {
    banco   = { dns = ["localhost", "banco"], ips = ["127.0.0.1", local.ip.banco] }
    broker  = { dns = ["localhost", "broker"], ips = ["127.0.0.1", local.ip.broker, aws_eip.publico["broker"].public_ip] }
    backend = { dns = ["localhost"], ips = ["127.0.0.1", local.ip.backend, aws_eip.publico["backend"].public_ip] }
  }

  arquivos = {
    banco = ["banco/servidor.crt", "banco/servidor.key", "banco/admin.password", "banco/processador.password",
    "banco/backend.password", "banco/painel.password", "banco/observador.password"]
    broker = ["mqtt/broker.crt", "mqtt/broker.key", "mqtt/ca.crt", "mqtt/mosquitto.passwd",
    "mqtt/observador.password", "banco/observador.password"]
    processador = ["mqtt/ca.crt", "mqtt/processador.password", "banco/processador.password"]
    backend = ["backend/servidor.crt", "backend/servidor.key", "backend/jwt.key", "mqtt/ca.crt",
    "mqtt/backend.password", "banco/backend.password", "banco/painel.password"]
  }

  gerados = {
    "banco/servidor.crt"   = tls_locally_signed_cert.servidor["banco"].cert_pem
    "banco/servidor.key"   = tls_private_key.servidor["banco"].private_key_pem
    "mqtt/broker.crt"      = tls_locally_signed_cert.servidor["broker"].cert_pem
    "mqtt/broker.key"      = tls_private_key.servidor["broker"].private_key_pem
    "backend/servidor.crt" = tls_locally_signed_cert.servidor["backend"].cert_pem
    "backend/servidor.key" = tls_private_key.servidor["backend"].private_key_pem
  }
}

resource "aws_vpc" "principal" {
  cidr_block           = "10.42.0.0/16"
  enable_dns_hostnames = true
  tags                 = { Name = "leite-de-pedra" }
}

resource "aws_internet_gateway" "principal" {
  vpc_id = aws_vpc.principal.id
}

resource "aws_subnet" "publica" {
  vpc_id                  = aws_vpc.principal.id
  cidr_block              = "10.42.1.0/24"
  availability_zone       = data.aws_availability_zones.disponiveis.names[0]
  map_public_ip_on_launch = true
}

resource "aws_route_table" "publica" {
  vpc_id = aws_vpc.principal.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.principal.id
  }
}

resource "aws_route_table_association" "publica" {
  subnet_id      = aws_subnet.publica.id
  route_table_id = aws_route_table.publica.id
}

resource "aws_security_group" "instancia" {
  for_each    = local.ip
  name        = "leite-de-pedra-${each.key}"
  description = "Leite de Pedra: ${each.key}"
  vpc_id      = aws_vpc.principal.id
}

resource "aws_vpc_security_group_egress_rule" "saida" {
  for_each          = local.ip
  security_group_id = aws_security_group.instancia[each.key].id
  ip_protocol       = "-1"
  cidr_ipv4         = "0.0.0.0/0"
}

resource "aws_vpc_security_group_ingress_rule" "interna" {
  for_each = {
    "banco-5433-broker"       = { para = "banco", porta = 5433, de = "broker" }
    "banco-5433-processador"  = { para = "banco", porta = 5433, de = "processador" }
    "banco-5433-backend"      = { para = "banco", porta = 5433, de = "backend" }
    "broker-8883-processador" = { para = "broker", porta = 8883, de = "processador" }
    "broker-8883-backend"     = { para = "broker", porta = 8883, de = "backend" }
    "broker-8090-backend"     = { para = "broker", porta = 8090, de = "backend" }
  }
  security_group_id            = aws_security_group.instancia[each.value.para].id
  referenced_security_group_id = aws_security_group.instancia[each.value.de].id
  ip_protocol                  = "tcp"
  from_port                    = each.value.porta
  to_port                      = each.value.porta
}

resource "aws_vpc_security_group_ingress_rule" "publica" {
  for_each = {
    for par in setproduct(["broker:8883", "backend:8444"], var.origens_publicas) :
    "${par[0]}-${par[1]}" => { para = split(":", par[0])[0], porta = tonumber(split(":", par[0])[1]), cidr = par[1] }
  }
  security_group_id = aws_security_group.instancia[each.value.para].id
  cidr_ipv4         = each.value.cidr
  ip_protocol       = "tcp"
  from_port         = each.value.porta
  to_port           = each.value.porta
}

resource "aws_vpc_security_group_ingress_rule" "acme" {
  security_group_id = aws_security_group.instancia["backend"].id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
}

resource "aws_eip" "publico" {
  for_each = toset(["broker", "backend"])
  domain   = "vpc"
  tags     = { Name = "leite-de-pedra-${each.key}" }
}

resource "aws_eip_association" "publico" {
  for_each      = aws_eip.publico
  allocation_id = each.value.id
  instance_id   = aws_instance.servidor[each.key].id
}

resource "tls_private_key" "servidor" {
  for_each  = local.certificados
  algorithm = "RSA"
  rsa_bits  = 2048
}

resource "tls_cert_request" "servidor" {
  for_each        = local.certificados
  private_key_pem = tls_private_key.servidor[each.key].private_key_pem
  dns_names       = each.value.dns
  ip_addresses    = each.value.ips
  subject {
    common_name = each.key
  }
}

resource "tls_locally_signed_cert" "servidor" {
  for_each              = local.certificados
  cert_request_pem      = tls_cert_request.servidor[each.key].cert_request_pem
  ca_private_key_pem    = file("${var.segredos}/mqtt/ca.key")
  ca_cert_pem           = file("${var.segredos}/mqtt/ca.crt")
  validity_period_hours = 19800
  allowed_uses          = ["digital_signature", "key_encipherment", "server_auth"]
}

resource "aws_ssm_parameter" "segredo" {
  for_each = toset(flatten([for instancia, lista in local.arquivos : [for f in lista : "${instancia}/${f}"]]))
  name     = "${local.prefixo}/${each.key}"
  type     = "SecureString"
  value    = try(local.gerados[regex("^[^/]+/(.+)$", each.key)[0]], file("${var.segredos}/${regex("^[^/]+/(.+)$", each.key)[0]}"))
}

resource "aws_s3_bucket" "fotos" {
  bucket_prefix = "leite-de-pedra-fotos-"
}

resource "aws_s3_bucket_public_access_block" "fotos" {
  bucket                  = aws_s3_bucket.fotos.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_lifecycle_configuration" "fotos" {
  bucket = aws_s3_bucket.fotos.id
  rule {
    id     = "leituras-1-dia"
    status = "Enabled"
    filter {
      prefix = "leituras/"
    }
    expiration {
      days = 1
    }
  }
}

resource "aws_rekognition_collection" "rostos" {
  collection_id = var.colecao
}

resource "aws_iam_role" "instancia" {
  for_each = local.ip
  name     = "leite-de-pedra-${each.key}"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "ec2.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy" "base" {
  for_each = local.ip
  name     = "sessao-e-segredos"
  role     = aws_iam_role.instancia[each.key].id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = ["ssm:UpdateInstanceInformation", "ssmmessages:CreateControlChannel",
        "ssmmessages:CreateDataChannel", "ssmmessages:OpenControlChannel", "ssmmessages:OpenDataChannel"]
        Resource = "*"
      },
      {
        Effect = "Allow"
        Action = "ssm:GetParametersByPath"
        Resource = ["arn:aws:ssm:${var.regiao}:${local.conta}:parameter${local.prefixo}/${each.key}",
        "arn:aws:ssm:${var.regiao}:${local.conta}:parameter${local.prefixo}/${each.key}/*"]
      },
    ]
  })
}

resource "aws_iam_role_policy" "backend" {
  name = "rekognition-e-fotos"
  role = aws_iam_role.instancia["backend"].id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["rekognition:IndexFaces", "rekognition:SearchFacesByImage", "rekognition:DeleteFaces", "rekognition:DescribeCollection"]
        Resource = aws_rekognition_collection.rostos.arn
      },
      {
        Effect   = "Allow"
        Action   = ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"]
        Resource = "${aws_s3_bucket.fotos.arn}/leituras/*"
      },
    ]
  })
}

resource "aws_iam_instance_profile" "instancia" {
  for_each = local.ip
  name     = "leite-de-pedra-${each.key}"
  role     = aws_iam_role.instancia[each.key].name
}

resource "aws_instance" "servidor" {
  for_each               = local.ip
  ami                    = data.aws_ssm_parameter.ubuntu.insecure_value
  instance_type          = var.tipo_instancia
  subnet_id              = aws_subnet.publica.id
  private_ip             = each.value
  vpc_security_group_ids = [aws_security_group.instancia[each.key].id]
  iam_instance_profile   = aws_iam_instance_profile.instancia[each.key].name

  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  root_block_device {
    volume_type = "gp3"
    volume_size = 20
    encrypted   = true
  }

  user_data = templatefile("${path.module}/iniciar.sh.tftpl", {
    instancia   = each.key
    servicos    = local.servicos[each.key]
    prefixo     = local.prefixo
    regiao      = var.regiao
    repositorio = var.repositorio
    branch      = var.branch
    colecao     = var.colecao
    bucket      = aws_s3_bucket.fotos.id
    ip_banco    = local.ip.banco
    ip_broker   = local.ip.broker
    sem_tls     = var.backend_sem_tls ? "1" : ""
    dominio     = local.dominio_backend
  })

  lifecycle {
    ignore_changes = [ami, user_data]
  }

  depends_on = [aws_ssm_parameter.segredo, aws_iam_role_policy.base, aws_iam_role_policy.backend]

  tags = { Name = "leite-de-pedra-${each.key}" }
}

locals {
  dominio_backend = "${replace(aws_eip.publico["backend"].public_ip, ".", "-")}.sslip.io"
  url_backend     = "${var.backend_sem_tls ? "http" : "https"}://${local.dominio_backend}:8444"
}

output "painel" {
  description = "Em HTTP a catraca do painel não abre a webcam (o navegador só libera em https ou localhost)"
  value       = "${local.url_backend}/painel/"
}

output "api_do_app" {
  description = "EXPO_PUBLIC_API_URL do app"
  value       = local.url_backend
}

output "broker" {
  description = "Endereço do broker para os ESP32 (BROKER no firmware)"
  value       = "${aws_eip.publico["broker"].public_ip}:8883"
}

output "bucket_fotos" {
  value = aws_s3_bucket.fotos.id
}

output "sessoes" {
  description = "Terminal em cada instância, sem SSH"
  value       = { for nome, i in aws_instance.servidor : nome => "aws ssm start-session --target ${i.id} --region ${var.regiao}" }
}
