output "kong_public_ip" {
  description = "Public IP address of the Kong gateway"
  value       = azurerm_public_ip.kong.ip_address
}

output "kong_private_ip" {
  description = "Private IP address of the Kong gateway"
  value       = azurerm_network_interface.kong.private_ip_address
}