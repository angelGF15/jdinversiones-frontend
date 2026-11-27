import { Routes } from '@angular/router';
import { authGuard, loggedInGuard, permissionGuard } from './core/guards';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/public/public-shell/public-shell.component').then(
        (m) => m.PublicShellComponent
      ),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/public/home/home.component').then((m) => m.HomeComponent),
      },
      {
        path: 'catalogo',
        loadComponent: () =>
          import('./features/public/catalog/catalog.component').then((m) => m.CatalogComponent),
      },
      {
        path: 'productos/:slug',
        loadComponent: () =>
          import('./features/public/product-detail/product-detail.component').then(
            (m) => m.ProductDetailComponent
          ),
      },
      {
        path: 'carrito',
        loadComponent: () =>
          import('./features/public/cart/cart-page.component').then((m) => m.CartPageComponent),
      },
      {
        path: 'checkout',
        loadComponent: () =>
          import('./features/public/checkout/checkout-page.component').then(
            (m) => m.CheckoutPageComponent
          ),
      },
      {
        path: 'pedido-confirmado/:orderNumber',
        loadComponent: () =>
          import('./features/public/order-confirmation/order-confirmation.component').then(
            (m) => m.OrderConfirmationComponent
          ),
      },
      {
        path: 'contacto',
        loadComponent: () =>
          import('./features/public/contact/contact-page.component').then(
            (m) => m.ContactPageComponent
          ),
      },
    ],
  },
  {
    path: 'login',
    canActivate: [loggedInGuard],
    loadComponent: () =>
      import('./features/auth/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'admin',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/admin/admin-shell/admin-shell.component').then(
        (m) => m.AdminShellComponent
      ),
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'dashboard',
      },
      {
        path: 'dashboard',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'DASHBOARD_VIEW' },
        loadComponent: () =>
          import('./features/admin/dashboard/dashboard.component').then(
            (m) => m.DashboardComponent
          ),
      },
      {
        path: 'sin-acceso',
        loadComponent: () =>
          import('./features/admin/no-access/no-access.component').then(
            (m) => m.NoAccessComponent
          ),
      },
      {
        path: 'users',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'USER_VIEW' },
        loadComponent: () =>
          import('./features/admin/users/users-list/users-list.component').then(
            (m) => m.UsersListComponent
          ),
      },
      {
        path: 'users/new',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'USER_CREATE' },
        loadComponent: () =>
          import('./features/admin/users/user-form/user-form.component').then(
            (m) => m.UserFormComponent
          ),
      },
      {
        path: 'users/:id/edit',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'USER_EDIT' },
        loadComponent: () =>
          import('./features/admin/users/user-form/user-form.component').then(
            (m) => m.UserFormComponent
          ),
      },
      {
        path: 'roles',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'ROLE_VIEW' },
        loadComponent: () =>
          import('./features/admin/roles/roles-list/roles-list.component').then(
            (m) => m.RolesListComponent
          ),
      },
      {
        path: 'roles/new',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'ROLE_CREATE' },
        loadComponent: () =>
          import('./features/admin/roles/role-form/role-form.component').then(
            (m) => m.RoleFormComponent
          ),
      },
      {
        path: 'roles/:id/edit',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'ROLE_EDIT' },
        loadComponent: () =>
          import('./features/admin/roles/role-form/role-form.component').then(
            (m) => m.RoleFormComponent
          ),
      },
      {
        path: 'permissions',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'PERMISSION_VIEW' },
        loadComponent: () =>
          import(
            './features/admin/permissions/permission-matrix/permission-matrix.component'
          ).then((m) => m.PermissionMatrixComponent),
      },
      {
        path: 'permissions/:roleId',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'PERMISSION_VIEW' },
        loadComponent: () =>
          import(
            './features/admin/permissions/permission-matrix/permission-matrix.component'
          ).then((m) => m.PermissionMatrixComponent),
      },
      {
        path: 'config',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'CONFIG_VIEW' },
        loadComponent: () =>
          import('./features/admin/config/config-page/config-page.component').then(
            (m) => m.ConfigPageComponent
          ),
      },
      {
        path: 'inventory/attributes',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'ATTRIBUTE_VIEW' },
        loadComponent: () =>
          import(
            './features/admin/inventory/attributes/attributes-list/attributes-list.component'
          ).then((m) => m.AttributesListComponent),
      },
      {
        path: 'inventory/brands',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'BRAND_VIEW' },
        loadComponent: () =>
          import(
            './features/admin/inventory/brands/brands-list/brands-list.component'
          ).then((m) => m.BrandsListComponent),
      },
      {
        path: 'inventory/categories',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'CATEGORY_VIEW' },
        loadComponent: () =>
          import(
            './features/admin/inventory/categories/categories-list/categories-list.component'
          ).then((m) => m.CategoriesListComponent),
      },
      {
        path: 'inventory/categories/new',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'CATEGORY_CREATE' },
        loadComponent: () =>
          import(
            './features/admin/inventory/categories/category-form/category-form.component'
          ).then((m) => m.CategoryFormComponent),
      },
      {
        path: 'inventory/categories/:id/edit',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'CATEGORY_EDIT' },
        loadComponent: () =>
          import(
            './features/admin/inventory/categories/category-form/category-form.component'
          ).then((m) => m.CategoryFormComponent),
      },
      {
        path: 'inventory/products',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'PRODUCT_VIEW' },
        loadComponent: () =>
          import(
            './features/admin/inventory/products/products-list/products-list.component'
          ).then((m) => m.ProductsListComponent),
      },
      {
        path: 'inventory/products/new',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'PRODUCT_CREATE' },
        loadComponent: () =>
          import(
            './features/admin/inventory/products/product-form/product-form.component'
          ).then((m) => m.ProductFormComponent),
      },
      {
        path: 'inventory/products/:id/edit',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'PRODUCT_EDIT' },
        loadComponent: () =>
          import(
            './features/admin/inventory/products/product-form/product-form.component'
          ).then((m) => m.ProductFormComponent),
      },
      {
        path: 'inventory/warehouses',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'WAREHOUSE_VIEW' },
        loadComponent: () =>
          import(
            './features/admin/inventory/warehouses/warehouses-list/warehouses-list.component'
          ).then((m) => m.WarehousesListComponent),
      },
      {
        path: 'inventory/warehouses/:id',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'WAREHOUSE_VIEW' },
        loadComponent: () =>
          import(
            './features/admin/inventory/warehouses/warehouse-detail/warehouse-detail.component'
          ).then((m) => m.WarehouseDetailComponent),
      },
      {
        path: 'inventory/lots',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'INVENTORY_LOTS_VIEW' },
        loadComponent: () =>
          import('./features/admin/inventory/lots/lots-list/lots-list.component').then(
            (m) => m.LotsListComponent
          ),
      },
      {
        path: 'inventory/lots/new',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'INVENTORY_LOTS_CREATE' },
        loadComponent: () =>
          import('./features/admin/inventory/lots/lot-form/lot-form.component').then(
            (m) => m.LotFormComponent
          ),
      },
      {
        path: 'inventory/lots/:id/edit',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'INVENTORY_LOTS_EDIT' },
        loadComponent: () =>
          import('./features/admin/inventory/lots/lot-form/lot-form.component').then(
            (m) => m.LotFormComponent
          ),
      },
      {
        path: 'inventory/lots/:id',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'INVENTORY_LOTS_VIEW' },
        loadComponent: () =>
          import('./features/admin/inventory/lots/lot-detail/lot-detail.component').then(
            (m) => m.LotDetailComponent
          ),
      },
      {
        path: 'inventory/movements',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'INVENTORY_VIEW' },
        loadComponent: () =>
          import(
            './features/admin/inventory/movements/movements-page/movements-page.component'
          ).then((m) => m.MovementsPageComponent),
      },
      {
        path: 'sales/register',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'SALES_CREATE' },
        loadComponent: () =>
          import(
            './features/admin/sales/register/sale-register/sale-register.component'
          ).then((m) => m.SaleRegisterComponent),
      },
      {
        path: 'sales/history',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'SALES_VIEW' },
        loadComponent: () =>
          import(
            './features/admin/sales/history/sales-history-list/sales-history-list.component'
          ).then((m) => m.SalesHistoryListComponent),
      },
      {
        path: 'sales/channels',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'SALES_CHANNEL_VIEW' },
        loadComponent: () =>
          import(
            './features/admin/sales/channels/channels-list/channels-list.component'
          ).then((m) => m.ChannelsListComponent),
      },
      {
        path: 'customers',
        pathMatch: 'full',
        redirectTo: 'customers/list',
      },
      {
        path: 'customers/list',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'CUSTOMER_VIEW' },
        loadComponent: () =>
          import(
            './features/admin/customers/customers-list/customers-list.component'
          ).then((m) => m.CustomersListComponent),
      },
      {
        path: 'customers/:id',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'CUSTOMER_VIEW' },
        loadComponent: () =>
          import(
            './features/admin/customers/customer-detail/customer-detail.component'
          ).then((m) => m.CustomerDetailComponent),
      },
      {
        path: 'orders',
        pathMatch: 'full',
        redirectTo: 'orders/list',
      },
      {
        path: 'orders/list',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'ORDER_VIEW' },
        loadComponent: () =>
          import(
            './features/admin/orders/orders-list/orders-list.component'
          ).then((m) => m.OrdersListComponent),
      },
      {
        path: 'orders/:id',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'ORDER_VIEW' },
        loadComponent: () =>
          import(
            './features/admin/orders/order-detail/order-detail.component'
          ).then((m) => m.OrderDetailComponent),
      },
      {
        path: 'reports',
        pathMatch: 'full',
        redirectTo: 'reports/inventory',
      },
      {
        path: 'reports/inventory',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'REPORT_VIEW' },
        loadComponent: () =>
          import(
            './features/admin/reports/inventory-report/inventory-report.component'
          ).then((m) => m.InventoryReportComponent),
      },
      {
        path: 'reports/sales',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'REPORT_VIEW' },
        loadComponent: () =>
          import(
            './features/admin/reports/sales-report/sales-report.component'
          ).then((m) => m.SalesReportComponent),
      },
      {
        path: 'reports/products',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'REPORT_VIEW' },
        loadComponent: () =>
          import(
            './features/admin/reports/products-report/products-report.component'
          ).then((m) => m.ProductsReportComponent),
      },
      {
        path: 'reports/channels',
        canActivate: [permissionGuard],
        data: { requiredPermission: 'REPORT_VIEW' },
        loadComponent: () =>
          import(
            './features/admin/reports/channels-report/channels-report.component'
          ).then((m) => m.ChannelsReportComponent),
      },
    ],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
