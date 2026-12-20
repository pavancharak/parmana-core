# ORGANIZATION TRAIL, stage 1. Draft: not applied. See README.md.
#
# One organization trail, created in the management account, logs all regions
# and all member accounts. Logs go to a bucket with Object Lock in compliance
# mode, encrypted with a dedicated KMS key. EventBridge rules send alerts for
# root use, for signing by any role other than the production signer, and for
# changes to the trail or to the signing key.

terraform {
  required_version = ">= 1.5"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.0" }
  }
}

provider "aws" {
  region  = var.region
  profile = var.aws_profile

  default_tags {
    tags = {
      project     = "parmana"
      environment = "management"
      managed-by  = "terraform"
      stack       = "org-trail"
    }
  }
}

variable "region" {
  type    = string
  default = "ap-south-1"
}

variable "aws_profile" {
  type        = string
  default     = "parmana-admin"
  description = "AWS CLI profile for the management account, from aws configure sso."
}

variable "expected_account_id" {
  type        = string
  description = "The management account this stack may run in. Plan and apply fail in any other account."
}

variable "trail_name" {
  type    = string
  default = "parmana-org-trail"
}

variable "log_retention_days" {
  type        = number
  default     = 365
  description = "Object Lock retention in days. In compliance mode nobody can shorten it, including root, until it expires. Owner decision before apply."
}

variable "alert_email" {
  type        = string
  description = "Address for security alerts. The recipient must confirm the SNS subscription."
}

variable "signer_role_name" {
  type        = string
  default     = "parmana-vercel-kms-signer"
  description = "The only role allowed to sign with the production key."
}

variable "enable_access_analyzer" {
  type    = bool
  default = true
}

data "aws_caller_identity" "current" {}

data "aws_organizations_organization" "org" {}

check "account_guard" {
  assert {
    condition     = data.aws_caller_identity.current.account_id == var.expected_account_id
    error_message = "Signed in to account ${data.aws_caller_identity.current.account_id}, expected ${var.expected_account_id}. Stop."
  }
}

locals {
  account_id  = data.aws_caller_identity.current.account_id
  org_id      = data.aws_organizations_organization.org.id
  trail_arn   = "arn:aws:cloudtrail:${var.region}:${local.account_id}:trail/${var.trail_name}"
  bucket_name = "parmana-org-trail-${local.account_id}-${var.region}"
  # Prefix of the signer's assumed-role ARN. Its session name varies, so match the prefix.
  signer_arn_prefix = "arn:aws:sts::${local.account_id}:assumed-role/${var.signer_role_name}/"
}

# ---------- Encryption key for the logs ----------

data "aws_iam_policy_document" "logs_key" {
  statement {
    sid       = "AccountAdministration"
    actions   = ["kms:*"]
    resources = ["*"]
    principals {
      type        = "AWS"
      identifiers = ["arn:aws:iam::${local.account_id}:root"]
    }
  }

  statement {
    sid       = "CloudTrailEncryptLogs"
    actions   = ["kms:GenerateDataKey*", "kms:DescribeKey"]
    resources = ["*"]
    principals {
      type        = "Service"
      identifiers = ["cloudtrail.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "aws:SourceArn"
      values   = [local.trail_arn]
    }
  }
}

resource "aws_kms_key" "logs" {
  description             = "Parmana organization trail logs"
  enable_key_rotation     = true
  deletion_window_in_days = 30
  policy                  = data.aws_iam_policy_document.logs_key.json
}

resource "aws_kms_alias" "logs" {
  name          = "alias/parmana-org-trail"
  target_key_id = aws_kms_key.logs.key_id
}

# ---------- Log bucket: Object Lock, encrypted, no public access ----------

resource "aws_s3_bucket" "logs" {
  bucket              = local.bucket_name
  object_lock_enabled = true

  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_s3_bucket_versioning" "logs" {
  bucket = aws_s3_bucket.logs.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_object_lock_configuration" "logs" {
  bucket = aws_s3_bucket.logs.id

  rule {
    default_retention {
      mode = "COMPLIANCE"
      days = var.log_retention_days
    }
  }

  depends_on = [aws_s3_bucket_versioning.logs]
}

resource "aws_s3_bucket_ownership_controls" "logs" {
  bucket = aws_s3_bucket.logs.id
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_public_access_block" "logs" {
  bucket                  = aws_s3_bucket.logs.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "logs" {
  bucket = aws_s3_bucket.logs.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm     = "aws:kms"
      kms_master_key_id = aws_kms_key.logs.arn
    }
    bucket_key_enabled = true
  }
}

data "aws_iam_policy_document" "logs_bucket" {
  statement {
    sid       = "DenyInsecureTransport"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [aws_s3_bucket.logs.arn, "${aws_s3_bucket.logs.arn}/*"]
    principals {
      type        = "*"
      identifiers = ["*"]
    }
    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }

  statement {
    sid       = "CloudTrailAclCheck"
    actions   = ["s3:GetBucketAcl"]
    resources = [aws_s3_bucket.logs.arn]
    principals {
      type        = "Service"
      identifiers = ["cloudtrail.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "aws:SourceArn"
      values   = [local.trail_arn]
    }
  }

  # Organization trails write to AWSLogs/<account-id> for the management account
  # and to AWSLogs/<organization-id> for every member account.
  statement {
    sid     = "CloudTrailWriteLogs"
    actions = ["s3:PutObject"]
    resources = [
      "${aws_s3_bucket.logs.arn}/AWSLogs/${local.account_id}/*",
      "${aws_s3_bucket.logs.arn}/AWSLogs/${local.org_id}/*",
    ]
    principals {
      type        = "Service"
      identifiers = ["cloudtrail.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "s3:x-amz-acl"
      values   = ["bucket-owner-full-control"]
    }
    condition {
      test     = "StringEquals"
      variable = "aws:SourceArn"
      values   = [local.trail_arn]
    }
  }
}

resource "aws_s3_bucket_policy" "logs" {
  bucket = aws_s3_bucket.logs.id
  policy = data.aws_iam_policy_document.logs_bucket.json

  depends_on = [aws_s3_bucket_public_access_block.logs]
}

# ---------- The organization trail ----------
#
# Prerequisite (once, in the management account, from the README):
#   aws organizations enable-aws-service-access --service-principal cloudtrail.amazonaws.com

resource "aws_cloudtrail" "org" {
  name                          = var.trail_name
  s3_bucket_name                = aws_s3_bucket.logs.id
  is_organization_trail         = true
  is_multi_region_trail         = true
  include_global_service_events = true
  enable_log_file_validation    = true
  kms_key_id                    = aws_kms_key.logs.arn

  # KMS API calls such as Sign are management events, so no data event selectors are needed.
  event_selector {
    read_write_type           = "All"
    include_management_events = true
  }

  depends_on = [
    aws_s3_bucket_policy.logs,
    aws_s3_bucket_server_side_encryption_configuration.logs,
    aws_s3_bucket_ownership_controls.logs,
  ]
}

# ---------- Alerts ----------

resource "aws_sns_topic" "alerts" {
  name = "parmana-security-alerts"
}

data "aws_iam_policy_document" "alerts_topic" {
  statement {
    sid       = "AllowEventBridgePublish"
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.alerts.arn]
    principals {
      type        = "Service"
      identifiers = ["events.amazonaws.com"]
    }
  }
}

resource "aws_sns_topic_policy" "alerts" {
  arn    = aws_sns_topic.alerts.arn
  policy = data.aws_iam_policy_document.alerts_topic.json
}

resource "aws_sns_topic_subscription" "alerts_email" {
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

resource "aws_cloudwatch_event_rule" "root_api_use" {
  name        = "parmana-root-api-use"
  description = "Any API call made with root credentials."
  event_pattern = jsonencode({
    "detail-type" = ["AWS API Call via CloudTrail"]
    detail        = { userIdentity = { type = ["Root"] } }
  })
}

resource "aws_cloudwatch_event_rule" "root_console_sign_in" {
  name        = "parmana-root-console-sign-in"
  description = "Console sign-in by the root user."
  event_pattern = jsonencode({
    "detail-type" = ["AWS Console Sign In via CloudTrail"]
    detail        = { userIdentity = { type = ["Root"] } }
  })
}

resource "aws_cloudwatch_event_rule" "unexpected_kms_sign" {
  name        = "parmana-unexpected-kms-sign"
  description = "KMS Sign by any principal other than the production signer role."
  event_pattern = jsonencode({
    source        = ["aws.kms"]
    "detail-type" = ["AWS API Call via CloudTrail"]
    detail = {
      eventSource  = ["kms.amazonaws.com"]
      eventName    = ["Sign"]
      userIdentity = { arn = [{ "anything-but" = { prefix = local.signer_arn_prefix } }] }
    }
  })
}

resource "aws_cloudwatch_event_rule" "trail_or_key_tampering" {
  name        = "parmana-trail-or-key-tampering"
  description = "Changes that could stop logging or weaken the signing key."
  event_pattern = jsonencode({
    "detail-type" = ["AWS API Call via CloudTrail"]
    detail = {
      eventSource = ["cloudtrail.amazonaws.com", "kms.amazonaws.com"]
      eventName = [
        "StopLogging", "DeleteTrail", "UpdateTrail", "PutEventSelectors",
        "DisableKey", "ScheduleKeyDeletion", "PutKeyPolicy", "DeleteAlias", "UpdateAlias",
      ]
    }
  })
}

resource "aws_cloudwatch_event_target" "root_api_use" {
  rule = aws_cloudwatch_event_rule.root_api_use.name
  arn  = aws_sns_topic.alerts.arn
}

resource "aws_cloudwatch_event_target" "root_console_sign_in" {
  rule = aws_cloudwatch_event_rule.root_console_sign_in.name
  arn  = aws_sns_topic.alerts.arn
}

resource "aws_cloudwatch_event_target" "unexpected_kms_sign" {
  rule = aws_cloudwatch_event_rule.unexpected_kms_sign.name
  arn  = aws_sns_topic.alerts.arn
}

resource "aws_cloudwatch_event_target" "trail_or_key_tampering" {
  rule = aws_cloudwatch_event_rule.trail_or_key_tampering.name
  arn  = aws_sns_topic.alerts.arn
}

# ---------- IAM Access Analyzer across the organization ----------
#
# Prerequisite (once): aws organizations enable-aws-service-access --service-principal access-analyzer.amazonaws.com

resource "aws_accessanalyzer_analyzer" "org" {
  count         = var.enable_access_analyzer ? 1 : 0
  analyzer_name = "parmana-org-analyzer"
  type          = "ORGANIZATION"
}

output "trail_arn" {
  value = aws_cloudtrail.org.arn
}

output "log_bucket" {
  value = aws_s3_bucket.logs.id
}

output "log_key_arn" {
  value = aws_kms_key.logs.arn
}

output "alerts_topic_arn" {
  value = aws_sns_topic.alerts.arn
}
