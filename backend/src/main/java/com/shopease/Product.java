package com.shopease;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

@Entity @Table(name="products")
class Product {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) public Long id;
    public String name,description;
    public BigDecimal price,mrp;
    public int stock;
    public boolean active;
    public long categoryId;
    @ElementCollection @CollectionTable(name="product_images",joinColumns=@JoinColumn(name="product_id"))
    @org.hibernate.annotations.BatchSize(size=64)
    @Column(name="url") public List<String> images;

    ProductView view(){
        return new ProductView(id,name,description,price,mrp,stock,active,categoryId,List.copyOf(images));
    }
}
record ProductView(Long id,String name,String description,BigDecimal price,BigDecimal mrp,int stock,boolean active,long categoryId,List<String> images){}
interface ProductRepository extends JpaRepository<Product,Long>{}
