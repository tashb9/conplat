
variable "subscription_id" {
  description = "Azure subscription ID"
  type        = string
  sensitive   = true
}

variable "resource_group_name" {
  description = "Existing Azure resource group"
  type        = string
  default     = "conplat-rg"
}

variable "virtual_network_name" {
  description = "Existing virtual network"
  type        = string
  default     = "conplat-vnet"
}

variable "subnet_name" {
  description = "Existing subnet"
  type        = string
  default     = "snet-francecentral-2"
}

variable "admin_source_ip" {
  description = "Administrator public IP address in CIDR notation"
  type        = string
}

variable "public_key_path" {
  description = "Path to the administrator's SSH public key"
  type        = string
}

variable "public_ip_name" {
  type    = string
  default = "kong-public-ip"
}

variable "network_security_group_name" {
  type    = string
  default = "kong-nsg"
}

variable "network_interface_name" {
  type    = string
  default = "kong-nic"
}

variable "virtual_machine_name" {
  type    = string
  default = "vm3-kong"
}

variable "vm_size" {
  type    = string
  default = "Standard_B2ts_v2"
}
