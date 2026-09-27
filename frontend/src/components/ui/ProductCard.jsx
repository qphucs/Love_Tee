import { Link } from 'react-router-dom';
import { Heart, Star } from 'lucide-react';
import { motion } from 'framer-motion';

const ProductCard = ({ product }) => {
  return (
    <motion.div 
      whileHover={{ y: -5 }}
      className="card group cursor-pointer"
    >
      <div className="relative aspect-[4/5] overflow-hidden bg-gray-100">
        <Link to={`/products/${product.id}`}>
          <img 
            src={product.image} 
            alt={product.name} 
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        </Link>
        
        {/* Badge */}
        {product.badge && (
          <div className="absolute top-3 left-3 bg-white/90 backdrop-blur text-primary-600 text-xs font-bold px-3 py-1.5 rounded-full shadow-sm">
            {product.badge}
          </div>
        )}

        {/* Favorite Button */}
        <button className="absolute top-3 right-3 w-8 h-8 bg-white/90 backdrop-blur rounded-full flex items-center justify-center text-gray-400 hover:text-primary-500 transition-colors shadow-sm z-10">
          <Heart className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4">
        <Link to={`/products/${product.id}`}>
          <h3 className="font-medium text-gray-900 mb-1 group-hover:text-primary-600 transition-colors line-clamp-1">
            {product.name}
          </h3>
        </Link>
        
        <div className="flex items-center gap-1 mb-2">
          <Star className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400" />
          <span className="text-xs text-gray-600 font-medium">{product.rating}</span>
          <span className="text-xs text-gray-400">({product.reviews})</span>
        </div>

        <div className="flex items-center gap-2 mb-3">
          <span className="font-bold text-primary-600">{product.price.toLocaleString('vi-VN')}đ</span>
          {product.originalPrice > product.price && (
            <span className="text-sm text-gray-400 line-through">{product.originalPrice.toLocaleString('vi-VN')}đ</span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {product.colors.map((color, index) => (
            <div 
              key={index} 
              className="w-4 h-4 rounded-full border border-gray-200"
              style={{ backgroundColor: color }}
            />
          ))}
          <span className="text-xs text-gray-400 ml-1">+{product.sizes.length} sizes</span>
        </div>
      </div>
    </motion.div>
  );
};

export default ProductCard;
